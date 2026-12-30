import { useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { apiRequest, formatAssetPrice, formatCurrency } from '../lib/api';
import type { TradeRecord } from '../types';

export function HistoryPage() {
  const [trades, setTrades] = useState<TradeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [sideFilter, setSideFilter] = useState<'all' | 'buy' | 'sell'>('all');

  useEffect(() => {
    apiRequest<{ trades: TradeRecord[] }>('/api/trades')
      .then((res) => setTrades(res.trades))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(
    () => (sideFilter === 'all' ? trades : trades.filter((t) => t.side === sideFilter)),
    [trades, sideFilter],
  );

  const exportCsv = () => {
    const header = ['Date', 'Symbol', 'Side', 'Quantity', 'Price', 'TotalValue', 'Fee', 'RealizedPnL', 'XP'];
    const rows = filtered.map((t) => [
      new Date(t.createdAt).toISOString(),
      t.symbol,
      t.side,
      t.quantity,
      t.price,
      t.totalValue,
      t.fee,
      t.realizedPnl,
      t.xpAwarded,
    ]);
    const csv = [header, ...rows].map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'requnex-trade-history.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)]">
          {(['all', 'buy', 'sell'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSideFilter(s)}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium capitalize ${
                sideFilter === s ? 'bg-blue-600 text-white' : 'text-[var(--text-secondary)]'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={filtered.length === 0}
          onClick={exportCsv}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:bg-white/5 disabled:opacity-50 text-xs font-medium"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export CSV</span>
        </button>
      </div>

      <section className="surface-panel rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-[var(--text-muted)]">Loading trade history...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[var(--text-muted)]">
            No transactions match the selected filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="hairline-b text-left text-xs text-[var(--text-muted)]">
                  <th className="py-3.5 px-5 font-medium">Timestamp</th>
                  <th className="py-3.5 px-4 font-medium">Symbol</th>
                  <th className="py-3.5 px-4 font-medium">Side</th>
                  <th className="py-3.5 px-4 font-medium text-right">Quantity</th>
                  <th className="py-3.5 px-4 font-medium text-right">Price</th>
                  <th className="py-3.5 px-4 font-medium text-right">Total</th>
                  <th className="py-3.5 px-4 font-medium text-right">Fee</th>
                  <th className="py-3.5 px-4 font-medium text-right">Realized P&amp;L</th>
                  <th className="py-3.5 px-5 font-medium text-right">XP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {filtered.map((t) => (
                  <tr key={t.id} className="hover:bg-white/[0.03]">
                    <td className="py-3 px-5 font-mono text-xs text-[var(--text-muted)] whitespace-nowrap">
                      {new Date(t.createdAt).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 font-mono font-medium">{t.symbol}</td>
                    <td className={`py-3 px-4 capitalize font-medium ${t.side === 'buy' ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {t.side}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{t.quantity}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {formatAssetPrice(t.price, t.category)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {formatCurrency(t.totalValue)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[var(--text-muted)]">
                      {formatCurrency(t.fee)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono tabular-nums ${
                        t.side === 'sell'
                          ? t.realizedPnl >= 0
                            ? 'text-emerald-400'
                            : 'text-rose-400'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {t.side === 'sell' ? formatCurrency(t.realizedPnl) : '—'}
                    </td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums text-blue-400">
                      +{t.xpAwarded}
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
