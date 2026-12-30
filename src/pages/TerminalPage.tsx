import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Check, Star } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest, formatAssetPrice, formatCurrency, formatSignedPct } from '../lib/api';
import { roundMoney, roundQuantity } from '../lib/gameRules';
import { soundEngine } from '../lib/soundEngine';
import type { PortfolioData, UserProfile } from '../types';

export function TerminalPage() {
  const {
    assets,
    portfolio,
    user,
    tradeFeeRate,
    selectedSymbol,
    setSelectedSymbol,
    setSessionUser,
    refreshMarket,
    refreshPortfolio,
    notify,
  } = useApp();

  const [categoryFilter, setCategoryFilter] = useState<'all' | 'stock' | 'crypto' | 'forex'>('all');
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [orderAmount, setOrderAmount] = useState('500');
  const [inputMode, setInputMode] = useState<'usd' | 'units'>('usd');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [orderError, setOrderError] = useState('');

  const filteredAssets = useMemo(
    () => (categoryFilter === 'all' ? assets : assets.filter((a) => a.category === categoryFilter)),
    [assets, categoryFilter],
  );

  const activeAsset = useMemo(
    () => assets.find((a) => a.symbol === selectedSymbol) ?? assets[0] ?? null,
    [assets, selectedSymbol],
  );

  const activePosition = useMemo(
    () => portfolio?.positions.find((p) => p.assetId === activeAsset?.id) ?? null,
    [portfolio, activeAsset],
  );

  const availableCash = portfolio?.summary.cashBalance ?? user?.cashBalance ?? 0;

  const computedQty = useMemo(() => {
    const val = Number(orderAmount);
    if (!activeAsset || !Number.isFinite(val) || val <= 0) return 0;
    return inputMode === 'usd'
      ? roundQuantity(val / activeAsset.currentPrice)
      : roundQuantity(val);
  }, [orderAmount, inputMode, activeAsset]);

  const grossValue = activeAsset ? roundMoney(computedQty * activeAsset.currentPrice) : 0;
  const fee = roundMoney(grossValue * tradeFeeRate);
  const totalWithFee = side === 'buy' ? roundMoney(grossValue + fee) : roundMoney(Math.max(0, grossValue - fee));

  const setPercent = (pct: number) => {
    if (!activeAsset) return;
    if (side === 'buy') {
      const targetUsd = roundMoney((availableCash * pct) / (1 + tradeFeeRate));
      setInputMode('usd');
      setOrderAmount(targetUsd.toFixed(2));
    } else if (activePosition) {
      const qty = roundQuantity(activePosition.quantity * pct);
      setInputMode('units');
      setOrderAmount(String(qty));
    }
    setOrderError('');
  };

  const handleToggleWatch = async () => {
    if (!activeAsset) return;
    try {
      await apiRequest(`/api/watchlist/${activeAsset.id}`, { method: 'POST' });
      await refreshMarket();
    } catch {
      notify('error', 'Could not update watchlist');
    }
  };

  const handleExecute = async () => {
    if (!activeAsset) return;
    setOrderError('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        trade: { side: 'buy' | 'sell'; symbol: string; quantity: number; realizedPnl: number; xpAwarded: number };
        user: UserProfile;
        portfolio: PortfolioData;
        leveledUp: boolean;
        newLevel: number;
        newLevelTitle: string;
        unlockedAchievements: { title: string; xpReward: number }[];
      }>('/api/trades', {
        method: 'POST',
        body: JSON.stringify({
          assetId: activeAsset.id,
          side,
          quantity: computedQty,
        }),
      });
      setSessionUser(res.user);
      await refreshPortfolio();
      setConfirmOpen(false);

      if (res.leveledUp) {
        soundEngine.playLevelUp();
        notify('success', `Level ${res.newLevel} reached`, res.newLevelTitle);
      } else if (side === 'buy') {
        soundEngine.playBuy();
      } else {
        soundEngine.playSell(res.trade.realizedPnl >= 0);
      }

      notify(
        'success',
        `${side === 'buy' ? 'Bought' : 'Sold'} ${res.trade.symbol}`,
        `${res.trade.quantity} units · +${res.trade.xpAwarded} XP${side === 'sell' ? ` · P&L ${formatCurrency(res.trade.realizedPnl)}` : ''}`,
      );
      for (const ach of res.unlockedAchievements) {
        notify('info', `Achievement unlocked: ${ach.title}`, `+${ach.xpReward} XP`);
      }
    } catch (err) {
      soundEngine.playError();
      const msg = err instanceof Error ? err.message : 'Order failed.';
      setOrderError(msg);
      setConfirmOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const openConfirm = () => {
    setOrderError('');
    if (!activeAsset || computedQty <= 0) {
      setOrderError('Enter a valid positive order size.');
      return;
    }
    if (grossValue < 1) {
      setOrderError('Minimum simulated order size is $1.00.');
      return;
    }
    if (side === 'buy' && totalWithFee > availableCash) {
      setOrderError('Insufficient virtual balance for this trade.');
      return;
    }
    if (side === 'sell' && (!activePosition || computedQty > activePosition.quantity + 1e-9)) {
      setOrderError('You do not hold enough units to sell this quantity.');
      return;
    }
    setConfirmOpen(true);
  };

  const isUp = (activeAsset?.changePct ?? 0) >= 0;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left column: Asset selector */}
        <section className="xl:col-span-3 surface-panel rounded-xl overflow-hidden flex flex-col max-h-[600px]">
          <div className="p-3 hairline-b">
            <div className="flex items-center gap-1 bg-[var(--bg-canvas)] p-1 rounded-lg">
              {(['all', 'stock', 'crypto', 'forex'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                    categoryFilter === cat
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-hairline)]">
            {filteredAssets.map((a) => {
              const selected = activeAsset?.symbol === a.symbol;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    setSelectedSymbol(a.symbol);
                    setOrderError('');
                  }}
                  className={`w-full px-4 py-3 flex items-center justify-between text-left transition-colors ${
                    selected ? 'bg-blue-600/15' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-mono text-sm font-medium">{a.symbol}</div>
                    <div className="text-xs text-[var(--text-muted)] truncate max-w-[130px]">{a.name}</div>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <div className="text-sm">{formatAssetPrice(a.currentPrice, a.category)}</div>
                    <div className={`text-xs ${a.changePct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {formatSignedPct(a.changePct)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Center: Price Chart & Asset details */}
        <section className="xl:col-span-6 surface-panel rounded-xl p-5 flex flex-col gap-5">
          {activeAsset ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="font-display text-2xl font-semibold">{activeAsset.symbol}</h2>
                    <button
                      type="button"
                      onClick={() => void handleToggleWatch()}
                      aria-label={activeAsset.watched ? 'Remove from watchlist' : 'Add to watchlist'}
                      className="p-1.5 rounded-md hover:bg-white/5 transition-colors"
                    >
                      <Star
                        className={`w-4 h-4 ${
                          activeAsset.watched ? 'text-amber-400 fill-amber-400' : 'text-[var(--text-muted)]'
                        }`}
                      />
                    </button>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    {activeAsset.name} · <span className="capitalize">{activeAsset.category}</span> · {activeAsset.sector}
                  </p>
                </div>
                <div className="text-right">
                  <div className="font-mono text-2xl font-semibold tabular-nums">
                    {formatAssetPrice(activeAsset.currentPrice, activeAsset.category)}
                  </div>
                  <div className={`font-mono text-xs tabular-nums ${isUp ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {formatSignedPct(activeAsset.changePct)} vs session open
                  </div>
                </div>
              </div>

              <div className="h-[290px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={activeAsset.history}>
                    <defs>
                      <linearGradient id="priceFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={isUp ? '#10b981' : '#f43f5e'} stopOpacity={0.32} />
                        <stop offset="95%" stopColor={isUp ? '#10b981' : '#f43f5e'} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#6e7f9f', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      minTickGap={28}
                    />
                    <YAxis
                      domain={['auto', 'auto']}
                      tick={{ fill: '#6e7f9f', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      width={64}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0b1120',
                        borderColor: 'rgba(148,163,184,0.2)',
                        borderRadius: '0.5rem',
                        fontSize: '12px',
                      }}
                      formatter={(val: unknown) => [formatAssetPrice(Number(val), activeAsset.category), 'Simulated price']}
                    />
                    <Area
                      type="monotone"
                      dataKey="price"
                      stroke={isUp ? '#10b981' : '#f43f5e'}
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#priceFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-3 gap-4 pt-2 hairline-t text-xs">
                <div>
                  <div className="text-[var(--text-muted)]">24h High (sim)</div>
                  <div className="font-mono tabular-nums mt-1">{formatAssetPrice(activeAsset.high24h, activeAsset.category)}</div>
                </div>
                <div>
                  <div className="text-[var(--text-muted)]">24h Low (sim)</div>
                  <div className="font-mono tabular-nums mt-1">{formatAssetPrice(activeAsset.low24h, activeAsset.category)}</div>
                </div>
                <div>
                  <div className="text-[var(--text-muted)]">Fee Rate</div>
                  <div className="font-mono tabular-nums mt-1">{(tradeFeeRate * 100).toFixed(2)}%</div>
                </div>
              </div>

              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                {activeAsset.description} Prices update on a simulated model and do not represent real exchanges.
              </p>
            </>
          ) : (
            <div className="py-20 text-center text-sm text-[var(--text-muted)]">Loading simulated markets...</div>
          )}
        </section>

        {/* Right: Order execution ticket */}
        <section className="xl:col-span-3 surface-panel rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--bg-canvas)]">
            <button
              type="button"
              onClick={() => {
                setSide('buy');
                setOrderError('');
              }}
              className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors ${
                side === 'buy' ? 'bg-emerald-600 text-white' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              Buy
            </button>
            <button
              type="button"
              onClick={() => {
                setSide('sell');
                setOrderError('');
              }}
              className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors ${
                side === 'sell' ? 'bg-rose-600 text-white' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              Sell
            </button>
          </div>

          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>{side === 'buy' ? 'Available cash' : 'Units held'}</span>
            <span className="font-mono tabular-nums text-[var(--text-primary)]">
              {side === 'buy'
                ? formatCurrency(availableCash)
                : activePosition
                  ? `${activePosition.quantity} ${activeAsset?.symbol}`
                  : `0 ${activeAsset?.symbol ?? ''}`}
            </span>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="order-amount" className="text-xs font-medium text-[var(--text-secondary)]">
                Order size ({inputMode === 'usd' ? 'USD' : 'Units'})
              </label>
              <button
                type="button"
                onClick={() => setInputMode((m) => (m === 'usd' ? 'units' : 'usd'))}
                className="text-xs text-blue-400 hover:text-blue-300"
              >
                Switch to {inputMode === 'usd' ? 'Units' : 'USD'}
              </button>
            </div>
            <input
              id="order-amount"
              type="number"
              min="0"
              step="any"
              value={orderAmount}
              onChange={(e) => {
                setOrderAmount(e.target.value);
                setOrderError('');
              }}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] font-mono text-sm tabular-nums focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {[0.1, 0.25, 0.5, 1].map((pct) => (
              <button
                key={pct}
                type="button"
                onClick={() => setPercent(pct)}
                className="py-1.5 rounded-md bg-[var(--bg-elevated)] hover:bg-white/10 text-xs font-mono text-[var(--text-secondary)] transition-colors"
              >
                {pct === 1 ? 'Max' : `${pct * 100}%`}
              </button>
            ))}
          </div>

          <div className="space-y-2 pt-3 hairline-t text-xs">
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Estimated units</span>
              <span className="font-mono tabular-nums">{computedQty}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Order value</span>
              <span className="font-mono tabular-nums">{formatCurrency(grossValue)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Simulated fee</span>
              <span className="font-mono tabular-nums">{formatCurrency(fee)}</span>
            </div>
            <div className="flex justify-between font-medium text-sm pt-2 hairline-t">
              <span>{side === 'buy' ? 'Total cost' : 'Est. proceeds'}</span>
              <span className="font-mono tabular-nums">{formatCurrency(totalWithFee)}</span>
            </div>
          </div>

          {orderError && (
            <div role="alert" className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
              {orderError}
            </div>
          )}

          <button
            type="button"
            disabled={!activeAsset || submitting}
            onClick={openConfirm}
            className={`w-full py-2.5 rounded-lg text-sm font-medium text-white transition-colors ${
              side === 'buy'
                ? 'bg-emerald-600 hover:bg-emerald-500'
                : 'bg-rose-600 hover:bg-rose-500'
            }`}
          >
            {side === 'buy' ? `Buy ${activeAsset?.symbol ?? ''}` : `Sell ${activeAsset?.symbol ?? ''}`}
          </button>
        </section>
      </div>

      {/* Open positions table */}
      <section className="surface-panel rounded-xl overflow-hidden">
        <div className="px-5 py-4 hairline-b flex items-center justify-between">
          <h3 className="font-display text-base font-semibold">Open positions</h3>
          <span className="text-xs text-[var(--text-muted)] font-mono tabular-nums">
            {portfolio?.positions.length ?? 0} active
          </span>
        </div>
        {!portfolio || portfolio.positions.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--text-muted)]">
            No open holdings yet. Execute a virtual buy order above to build your portfolio.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="hairline-b text-left text-xs text-[var(--text-muted)]">
                  <th className="py-3 px-5 font-medium">Asset</th>
                  <th className="py-3 px-4 font-medium text-right">Units</th>
                  <th className="py-3 px-4 font-medium text-right">Avg Entry</th>
                  <th className="py-3 px-4 font-medium text-right">Price</th>
                  <th className="py-3 px-4 font-medium text-right">Market Value</th>
                  <th className="py-3 px-4 font-medium text-right">Unrealized P&amp;L</th>
                  <th className="py-3 px-5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {portfolio.positions.map((pos) => {
                  const live = assets.find((a) => a.id === pos.assetId);
                  const displayPrice = live ? live.currentPrice : pos.currentPrice;
                  const marketValue = displayPrice * pos.quantity;
                  const costBasis = pos.avgEntryPrice * pos.quantity;
                  const unrealizedPnl = marketValue - costBasis;
                  const unrealizedPnlPct = costBasis > 0 ? (unrealizedPnl / costBasis) * 100 : 0;
                  return (
                  <tr key={pos.id} className="hover:bg-white/[0.03]">
                    <td className="py-3 px-5 font-mono font-medium">{pos.symbol}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{pos.quantity}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                      {formatAssetPrice(pos.avgEntryPrice, pos.category)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {formatAssetPrice(displayPrice, pos.category)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {formatCurrency(marketValue)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono tabular-nums ${
                        unrealizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formatCurrency(unrealizedPnl)} ({formatSignedPct(unrealizedPnlPct)})
                    </td>
                    <td className="py-3 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSymbol(pos.symbol);
                          setSide('sell');
                          setInputMode('units');
                          setOrderAmount(String(pos.quantity));
                        }}
                        className="px-3 py-1 rounded-md bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 text-xs font-medium transition-colors"
                      >
                        Prepare sell
                      </button>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Order Confirmation Modal */}
      {confirmOpen && activeAsset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div role="dialog" aria-modal="true" aria-labelledby="confirm-title" className="surface-elevated rounded-2xl max-w-sm w-full p-6 space-y-5 shadow-2xl">
            <div>
              <h3 id="confirm-title" className="font-display text-lg font-semibold">
                Confirm simulated {side} order
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Virtual funds only — verified atomically on the server.
              </p>
            </div>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Asset</span>
                <span className="font-mono font-medium">{activeAsset.symbol}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Quantity</span>
                <span className="font-mono tabular-nums">{computedQty}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Market price</span>
                <span className="font-mono tabular-nums">{formatAssetPrice(activeAsset.currentPrice, activeAsset.category)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Simulated fee</span>
                <span className="font-mono tabular-nums">{formatCurrency(fee)}</span>
              </div>
              <div className="flex justify-between font-semibold pt-2 hairline-t">
                <span>{side === 'buy' ? 'Total debit' : 'Net proceeds'}</span>
                <span className="font-mono tabular-nums">{formatCurrency(totalWithFee)}</span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="flex-1 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleExecute()}
                className={`flex-1 py-2 rounded-lg text-sm font-medium text-white inline-flex items-center justify-center gap-1.5 ${
                  side === 'buy' ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-rose-600 hover:bg-rose-500'
                }`}
              >
                <Check className="w-4 h-4" />
                <span>{submitting ? 'Executing...' : 'Confirm order'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
