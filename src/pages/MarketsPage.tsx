import { useMemo, useState } from 'react';
import { Search, Star } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest, formatAssetPrice, formatSignedPct } from '../lib/api';

export function MarketsPage() {
  const { assets, setSelectedSymbol, navigate, refreshMarket, notify, user } = useApp();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | 'stock' | 'crypto' | 'forex' | 'watchlist'>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return assets.filter((a) => {
      if (category === 'watchlist' && !a.watched) return false;
      if (category !== 'all' && category !== 'watchlist' && a.category !== category) return false;
      if (!q) return true;
      return (
        a.symbol.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.sector.toLowerCase().includes(q)
      );
    });
  }, [assets, query, category]);

  const toggleWatch = async (assetId: number) => {
    if (!user) {
      navigate('/login');
      return;
    }
    try {
      await apiRequest(`/api/watchlist/${assetId}`, { method: 'POST' });
      await refreshMarket();
    } catch {
      notify('error', 'Failed to update watchlist');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-lg">
          {(['all', 'stock', 'crypto', 'forex', 'watchlist'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                category === cat
                  ? 'bg-blue-600 text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {cat === 'stock' ? 'Stocks' : cat}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search symbol or sector..."
            aria-label="Search simulated assets"
            className="w-full pl-9 pr-3.5 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm focus:outline-none focus:border-blue-500"
          />
        </div>
      </div>

      <section className="surface-panel rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="hairline-b text-left text-xs text-[var(--text-muted)]">
                <th className="py-3.5 px-4 w-10" aria-label="Watchlist" />
                <th className="py-3.5 px-4 font-medium">Symbol</th>
                <th className="py-3.5 px-4 font-medium">Instrument</th>
                <th className="py-3.5 px-4 font-medium">Sector</th>
                <th className="py-3.5 px-4 font-medium text-right">Simulated Price</th>
                <th className="py-3.5 px-4 font-medium text-right">Session Change</th>
                <th className="py-3.5 px-5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-sm text-[var(--text-muted)]">
                    No matching simulated assets found.
                  </td>
                </tr>
              ) : (
                filtered.map((a) => (
                  <tr key={a.id} className="hover:bg-white/[0.03] transition-colors">
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => void toggleWatch(a.id)}
                        aria-label={a.watched ? `Remove ${a.symbol} from watchlist` : `Add ${a.symbol} to watchlist`}
                        className="p-1 text-[var(--text-muted)] hover:text-amber-400"
                      >
                        <Star className={`w-4 h-4 ${a.watched ? 'text-amber-400 fill-amber-400' : ''}`} />
                      </button>
                    </td>
                    <td className="py-3 px-4 font-mono font-medium">{a.symbol}</td>
                    <td className="py-3 px-4 text-[var(--text-secondary)]">{a.name}</td>
                    <td className="py-3 px-4 text-xs text-[var(--text-muted)]">{a.sector}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {formatAssetPrice(a.currentPrice, a.category)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono tabular-nums ${
                        a.changePct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formatSignedPct(a.changePct)}
                    </td>
                    <td className="py-3 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSymbol(a.symbol);
                          navigate('/terminal');
                        }}
                        className="px-3.5 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors"
                      >
                        Trade
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
