import { useEffect, useState } from 'react';
import { Award, Lock } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import { LEVEL_DEFINITIONS } from '../lib/gameRules';
import type { AchievementItem } from '../types';

export function AchievementsPage() {
  const { user, levelInfo } = useApp();
  const [items, setItems] = useState<AchievementItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ achievements: AchievementItem[] }>('/api/achievements')
      .then((res) => setItems(res.achievements))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const unlockedCount = items.filter((a) => a.unlocked).length;

  return (
    <div className="space-y-6">
      <div className="surface-panel rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold">
            {unlockedCount} of {items.length || 8} achievements unlocked
          </h2>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Current rank: Level {levelInfo?.level ?? user?.level ?? 1} · {levelInfo?.title ?? 'Beginner Trader'} ({user?.xp ?? 0} XP)
          </p>
        </div>
        <div className="w-full sm:w-56">
          <div className="h-2 rounded-full bg-slate-800/80 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-blue-500 to-violet-500"
              style={{ width: `${items.length ? Math.round((unlockedCount / items.length) * 100) : 0}%` }}
            />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="p-10 text-center text-sm text-[var(--text-muted)]">Loading achievements...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {items.map((a) => (
            <div
              key={a.id}
              className={`surface-panel rounded-xl p-5 flex flex-col gap-3 ${
                a.unlocked ? 'border-violet-500/40' : 'opacity-75'
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                    a.unlocked ? 'bg-violet-600/25 text-violet-300' : 'bg-white/5 text-[var(--text-muted)]'
                  }`}
                >
                  {a.unlocked ? <Award className="w-5 h-5" /> : <Lock className="w-4 h-4" />}
                </span>
                <span className="font-mono text-xs tabular-nums text-blue-400">+{a.xpReward} XP</span>
              </div>
              <div>
                <h3 className="font-display text-base font-semibold">{a.title}</h3>
                <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">{a.description}</p>
              </div>
              <div className="mt-auto pt-2 text-[11px] text-[var(--text-muted)]">
                {a.unlocked && a.unlockedAt
                  ? `Unlocked ${new Date(a.unlockedAt).toLocaleDateString()}`
                  : 'Locked'}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Level roadmap */}
      <section className="surface-panel rounded-xl overflow-hidden">
        <div className="px-5 py-4 hairline-b">
          <h3 className="font-display text-base font-semibold">Rank progression ladder</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="hairline-b text-left text-xs text-[var(--text-muted)]">
                <th className="py-3 px-5 font-medium">Level</th>
                <th className="py-3 px-4 font-medium">Title</th>
                <th className="py-3 px-4 font-medium text-right">Minimum XP</th>
                <th className="py-3 px-5 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {LEVEL_DEFINITIONS.map((lvl) => {
                const reached = (user?.xp ?? 0) >= lvl.minXp;
                const current = (levelInfo?.level ?? 1) === lvl.level;
                return (
                  <tr key={lvl.level} className={current ? 'bg-blue-600/10' : ''}>
                    <td className="py-3 px-5 font-mono tabular-nums">Level {lvl.level}</td>
                    <td className="py-3 px-4 font-medium">{lvl.title}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                      {lvl.minXp.toLocaleString()} XP
                    </td>
                    <td className={`py-3 px-5 text-right text-xs ${reached ? 'text-emerald-400' : 'text-[var(--text-muted)]'}`}>
                      {current ? 'Current rank' : reached ? 'Achieved' : 'Upcoming'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
