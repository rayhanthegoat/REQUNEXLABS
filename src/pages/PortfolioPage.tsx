import { lazy, Suspense } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { useApp } from '../context/AppContext';
import { formatAssetPrice, formatCurrency, formatSignedPct } from '../lib/api';

const MarketNexus3D = lazy(() =>
  import('../components/MarketNexus3D').then((m) => ({ default: m.MarketNexus3D })),
);

const COLORS = ['#2f6bff', '#38bdf8', '#7c4dff', '#10b981'];

export function PortfolioPage() {
  const { portfolio, assets, navigate, setSelectedSymbol } = useApp();

  const allocation = portfolio?.allocation ?? [];
  const summary = portfolio?.summary;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-panel rounded-xl p-4 lg:p-5">
          <div className="text-xs text-[var(--text-muted)]">Net Worth (Virtual)</div>
          <div className="mt-2 font-mono text-xl lg:text-2xl font-semibold tabular-nums">
            {formatCurrency(summary?.totalValue ?? 10000)}
          </div>
        </div>
        <div className="surface-panel rounded-xl p-4 lg:p-5">
          <div className="text-xs text-[var(--text-muted)]">Invested Holdings</div>
          <div className="mt-2 font-mono text-xl lg:text-2xl font-semibold tabular-nums">
            {formatCurrency(summary?.holdingsValue ?? 0)}
          </div>
        </div>
        <div className="surface-panel rounded-xl p-4 lg:p-5">
          <div className="text-xs text-[var(--text-muted)]">Unrealized P&amp;L</div>
          <div
            className={`mt-2 font-mono text-xl lg:text-2xl font-semibold tabular-nums ${
              (summary?.unrealizedPnl ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatCurrency(summary?.unrealizedPnl ?? 0)}
          </div>
        </div>
        <div className="surface-panel rounded-xl p-4 lg:p-5">
          <div className="text-xs text-[var(--text-muted)]">Realized P&amp;L</div>
          <div
            className={`mt-2 font-mono text-xl lg:text-2xl font-semibold tabular-nums ${
              (portfolio?.realizedPnl ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatCurrency(portfolio?.realizedPnl ?? 0)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 surface-panel rounded-xl p-5 flex flex-col">
          <h3 className="font-display text-base font-semibold mb-4">Asset allocation</h3>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={allocation}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={58}
                  outerRadius={90}
                  paddingAngle={2}
                >
                  {allocation.map((entry, i) => (
                    <Cell key={entry.name} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0b1120',
                    borderColor: 'rgba(148,163,184,0.2)',
                    borderRadius: '0.5rem',
                    fontSize: '12px',
                  }}
                  formatter={(v: unknown) => [formatCurrency(Number(v)), 'Value']}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
            {allocation.map((a, i) => (
              <div key={a.name} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-[var(--text-secondary)]">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: COLORS[i % COLORS.length] }}
                  />
                  {a.name}
                </span>
                <span className="font-mono tabular-nums">{formatCurrency(a.value)}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-7 surface-panel rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-base font-semibold">3D market visualization</h3>
            <span className="text-xs text-[var(--text-muted)]">Drag to orbit</span>
          </div>
          <Suspense
            fallback={
              <div className="flex-1 min-h-[260px] rounded-xl bg-[#060a16] flex items-center justify-center text-sm text-slate-400">
                Loading 3D scene...
              </div>
            }
          >
            <MarketNexus3D assets={assets} compact className="flex-1 min-h-[260px]" />
          </Suspense>
        </section>
      </div>

      <section className="surface-panel rounded-xl overflow-hidden">
        <div className="px-5 py-4 hairline-b">
          <h3 className="font-display text-base font-semibold">Current holdings</h3>
        </div>
        {!portfolio || portfolio.positions.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-[var(--text-muted)]">
              Your entire virtual balance is currently held in cash.
            </p>
            <button
              type="button"
              onClick={() => navigate('/markets')}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium"
            >
              Browse simulated markets
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="hairline-b text-left text-xs text-[var(--text-muted)]">
                  <th className="py-3 px-5 font-medium">Instrument</th>
                  <th className="py-3 px-4 font-medium text-right">Units</th>
                  <th className="py-3 px-4 font-medium text-right">Avg Entry</th>
                  <th className="py-3 px-4 font-medium text-right">Market Price</th>
                  <th className="py-3 px-4 font-medium text-right">Value</th>
                  <th className="py-3 px-5 font-medium text-right">P&amp;L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {portfolio.positions.map((pos) => (
                  <tr
                    key={pos.id}
                    className="hover:bg-white/[0.03] cursor-pointer"
                    onClick={() => {
                      setSelectedSymbol(pos.symbol);
                      navigate('/terminal');
                    }}
                  >
                    <td className="py-3 px-5">
                      <div className="font-mono font-medium">{pos.symbol}</div>
                      <div className="text-xs text-[var(--text-muted)]">{pos.name}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{pos.quantity}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                      {formatAssetPrice(pos.avgEntryPrice, pos.category)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {formatAssetPrice(pos.currentPrice, pos.category)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {formatCurrency(pos.marketValue)}
                    </td>
                    <td
                      className={`py-3 px-5 text-right font-mono tabular-nums ${
                        pos.unrealizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formatCurrency(pos.unrealizedPnl)} ({formatSignedPct(pos.unrealizedPnlPct)})
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
