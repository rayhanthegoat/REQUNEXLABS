import { useEffect, useState } from 'react';
import { Check, Flame, Gift } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest, formatCurrency } from '../lib/api';
import { computeDailyReward, getDateKey } from '../lib/gameRules';
import { soundEngine } from '../lib/soundEngine';
import type { MissionItem, RewardLogItem, UserProfile } from '../types';

export function MissionsPage() {
  const { user, setSessionUser, refreshPortfolio, notify } = useApp();
  const [missions, setMissions] = useState<MissionItem[]>([]);
  const [rewards, setRewards] = useState<RewardLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [claimingId, setClaimingId] = useState<number | null>(null);
  const [claimingDaily, setClaimingDaily] = useState(false);

  const loadData = async () => {
    try {
      const [m, r] = await Promise.all([
        apiRequest<{ missions: MissionItem[] }>('/api/missions'),
        apiRequest<{ rewards: RewardLogItem[] }>('/api/rewards/history'),
      ]);
      setMissions(m.missions);
      setRewards(r.rewards);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const todayKey = getDateKey();
  const dailyClaimed = user?.lastDailyRewardDate === todayKey;
  const previewReward = computeDailyReward((user?.streakDays ?? 1) + (dailyClaimed ? 0 : 1));

  const handleClaimDaily = async () => {
    setClaimingDaily(true);
    try {
      const res = await apiRequest<{
        user: UserProfile;
        reward: { cashBonus: number; xpBonus: number };
        leveledUp: boolean;
      }>('/api/rewards/daily', { method: 'POST' });
      setSessionUser(res.user);
      await refreshPortfolio();
      await loadData();
      if (res.leveledUp) soundEngine.playLevelUp();
      else soundEngine.playReward();
      notify('success', 'Daily login bonus claimed', `+${formatCurrency(res.reward.cashBonus)} · +${res.reward.xpBonus} XP`);
    } catch (err) {
      soundEngine.playError();
      notify('error', 'Unable to claim', err instanceof Error ? err.message : undefined);
    } finally {
      setClaimingDaily(false);
    }
  };

  const handleClaimMission = async (missionId: number) => {
    setClaimingId(missionId);
    try {
      const res = await apiRequest<{ user: UserProfile; leveledUp: boolean }>(
        `/api/missions/${missionId}/claim`,
        { method: 'POST' },
      );
      setSessionUser(res.user);
      await refreshPortfolio();
      await loadData();
      if (res.leveledUp) soundEngine.playLevelUp();
      else soundEngine.playReward();
      notify('success', 'Mission reward claimed');
    } catch (err) {
      soundEngine.playError();
      notify('error', 'Could not claim mission', err instanceof Error ? err.message : undefined);
    } finally {
      setClaimingId(null);
    }
  };

  const dailyMissions = missions.filter((m) => m.kind === 'daily');
  const weeklyMissions = missions.filter((m) => m.kind === 'weekly');

  return (
    <div className="space-y-6">
      {/* Daily Login Reward Card */}
      <section className="surface-panel rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-start gap-4">
          <span className="w-11 h-11 rounded-xl bg-violet-600/20 text-violet-300 flex items-center justify-center shrink-0">
            <Gift className="w-5 h-5" />
          </span>
          <div>
            <h2 className="font-display text-lg font-semibold">Daily login bonus</h2>
            <p className="text-sm text-[var(--text-secondary)] mt-0.5 flex flex-wrap items-center gap-x-2">
              <span className="inline-flex items-center gap-1 text-amber-300">
                <Flame className="w-3.5 h-3.5" />
                {user?.streakDays ?? 1}-day streak
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Next reward: {formatCurrency(previewReward.cashBonus)} virtual cash + {previewReward.xpBonus} XP
              </span>
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={dailyClaimed || claimingDaily}
          onClick={() => void handleClaimDaily()}
          className={`px-5 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
            dailyClaimed
              ? 'bg-[var(--bg-elevated)] text-[var(--text-muted)] cursor-not-allowed'
              : 'bg-violet-600 hover:bg-violet-500 text-white'
          }`}
        >
          {dailyClaimed ? 'Claimed for today' : claimingDaily ? 'Claiming...' : 'Claim bonus'}
        </button>
      </section>

      {loading ? (
        <div className="p-10 text-center text-sm text-[var(--text-muted)]">Loading missions...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {[
            { title: 'Daily missions', items: dailyMissions },
            { title: 'Weekly challenges', items: weeklyMissions },
          ].map((group) => (
            <section key={group.title} className="surface-panel rounded-xl p-5 space-y-4">
              <h3 className="font-display text-base font-semibold">{group.title}</h3>
              <div className="space-y-4">
                {group.items.map((m) => {
                  const pct = Math.min(100, Math.round((m.progress / m.targetValue) * 100));
                  return (
                    <div key={m.id} className="py-3 first:pt-0 hairline-b last:border-b-0 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-medium">{m.title}</div>
                          <div className="text-xs text-[var(--text-muted)] mt-0.5">{m.description}</div>
                        </div>
                        <div className="text-right text-xs font-mono tabular-nums shrink-0 text-blue-400">
                          <div>+{m.xpReward} XP</div>
                          {m.cashReward > 0 && <div className="text-emerald-400">+{formatCurrency(m.cashReward)}</div>}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="flex-1 h-1.5 rounded-full bg-slate-800/80 overflow-hidden">
                          <div
                            className={`h-full transition-all ${m.completed ? 'bg-emerald-500' : 'bg-blue-500'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
                          {m.progress}/{m.targetValue}
                        </span>
                        <button
                          type="button"
                          disabled={!m.completed || m.claimed || claimingId === m.id}
                          onClick={() => void handleClaimMission(m.id)}
                          className={`px-3 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap ${
                            m.claimed
                              ? 'bg-emerald-500/15 text-emerald-400 cursor-default'
                              : m.completed
                                ? 'bg-blue-600 hover:bg-blue-500 text-white'
                                : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] cursor-not-allowed'
                          }`}
                        >
                          {m.claimed ? (
                            <>
                              <Check className="w-3 h-3" /> Claimed
                            </>
                          ) : claimingId === m.id ? (
                            'Claiming...'
                          ) : (
                            'Claim'
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Reward History */}
      <section className="surface-panel rounded-xl overflow-hidden">
        <div className="px-5 py-4 hairline-b">
          <h3 className="font-display text-base font-semibold">Reward history</h3>
        </div>
        {rewards.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--text-muted)]">
            No rewards recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {rewards.slice(0, 15).map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 px-5 text-xs font-mono text-[var(--text-muted)] whitespace-nowrap">
                      {new Date(r.createdAt).toLocaleString()}
                    </td>
                    <td className="py-3 px-4">{r.description}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-blue-400">
                      {r.xpDelta > 0 ? `+${r.xpDelta} XP` : '—'}
                    </td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums text-emerald-400">
                      {r.cashDelta > 0 ? `+${formatCurrency(r.cashDelta)}` : '—'}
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
