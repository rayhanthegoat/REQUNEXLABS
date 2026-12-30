import { useEffect, useState } from 'react';
import { Award } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest, formatCurrency, formatSignedPct } from '../lib/api';
import { Avatar } from '../components/Avatar';
import { BrandLogo } from '../components/BrandLogo';
import type { LeaderboardEntry } from '../types';

export function LeaderboardPage() {
  const { user, navigate } = useApp();
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ leaderboard: LeaderboardEntry[] }>('/api/leaderboard')
      .then((res) => setEntries(res.leaderboard))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const content = (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-xl font-semibold">Global leaderboard</h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Ranked by XP and virtual portfolio performance. Demo accounts are clearly labeled; private emails are never exposed.
          </p>
        </div>
      </div>

      <section className="surface-panel rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-[var(--text-muted)]">Loading rankings...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="hairline-b text-left text-xs text-[var(--text-muted)]">
                  <th className="py-3.5 px-5 font-medium w-16">Rank</th>
                  <th className="py-3.5 px-4 font-medium">Player</th>
                  <th className="py-3.5 px-4 font-medium">Level</th>
                  <th className="py-3.5 px-4 font-medium text-right">XP</th>
                  <th className="py-3.5 px-4 font-medium text-right">Portfolio</th>
                  <th className="py-3.5 px-4 font-medium text-right">Return</th>
                  <th className="py-3.5 px-5 font-medium text-right">Badges</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {entries.map((row) => {
                  const isSelf = user?.id === row.id;
                  return (
                    <tr
                      key={row.id}
                      className={`${isSelf ? 'bg-blue-600/12' : 'hover:bg-white/[0.03]'} transition-colors`}
                    >
                      <td className="py-3.5 px-5 font-mono tabular-nums font-semibold">#{row.rank}</td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <Avatar username={row.username} src={row.avatarUrl} color={row.avatarColor} size={34} />
                          <div>
                            <div className="font-medium">
                              {row.username}
                              {isSelf && <span className="text-xs text-blue-400 ml-2">You</span>}
                            </div>
                            <div className="text-xs text-[var(--text-muted)]">
                              {row.isDemo ? 'Demo profile' : 'Player'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[var(--text-secondary)]">
                        L{row.level} · {row.levelTitle}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-blue-400">
                        {row.xp.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                        {formatCurrency(row.portfolioValue)}
                      </td>
                      <td
                        className={`py-3.5 px-4 text-right font-mono tabular-nums ${
                          row.returnPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {formatSignedPct(row.returnPct)}
                      </td>
                      <td className="py-3.5 px-5 text-right font-mono tabular-nums">
                        <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                          <Award className="w-3.5 h-3.5 text-violet-400" />
                          {row.badgeCount}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );

  // Accessible both publicly from Landing and inside AppShell when logged in
  if (!user) {
    return (
      <div className="min-h-screen bg-[#050811] text-[#eef2ff] flex flex-col">
        <header className="h-16 px-5 lg:px-10 flex items-center justify-between border-b border-white/10">
          <button type="button" onClick={() => navigate('/')}>
            <BrandLogo size={26} />
          </button>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium"
          >
            Sign in
          </button>
        </header>
        <main className="max-w-[1200px] w-full mx-auto p-5 lg:p-10">{content}</main>
      </div>
    );
  }

  return content;
}
