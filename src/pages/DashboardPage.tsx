import { useEffect, useState } from 'react';
import { Award, Flame, Gift, TrendingDown, TrendingUp } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest, formatAssetPrice, formatCurrency, formatSignedPct } from '../lib/api';
import { getDateKey } from '../lib/gameRules';
import { soundEngine } from '../lib/soundEngine';
import { Avatar } from '../components/Avatar';
import type { AchievementItem, MissionItem, TradeRecord, UserProfile } from '../types';

export function DashboardPage() {
  const {
    user,
    levelInfo,
    portfolio,
    assets,
    navigate,
    setSelectedSymbol,
    setSessionUser,
    refreshPortfolio,
    notify,
  } = useApp();

  const [trades, setTrades] = useState<TradeRecord[]>([]);
  const [missions, setMissions] = useState<MissionItem[]>([]);
  const [achievements, setAchievements] = useState<AchievementItem[]>([]);
  const [claiming, setClaiming] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest<{ trades: TradeRecord[] }>('/api/trades'),
      apiRequest<{ missions: MissionItem[] }>('/api/missions'),
      apiRequest<{ achievements: AchievementItem[] }>('/api/achievements'),
    ])
      .then(([t, m, a]) => {
        if (!active) return;
        setTrades(t.trades.slice(0, 5));
        setMissions(m.missions.slice(0, 3));
        setAchievements(a.achievements);
      })
      .catch(() => {
        // handled silently on first load
      });
    return () => {
      active = false;
    };
  }, [user?.xp, user?.cashBalance]);

  const todayKey = getDateKey();
  const dailyClaimed = user?.lastDailyRewardDate === todayKey;

  const handleClaimDaily = async () => {
    setClaiming(true);
    try {
      const res = await apiRequest<{
        user: UserProfile;
        reward: { cashBonus: number; xpBonus: number };
        leveledUp: boolean;
      }>('/api/rewards/daily', { method: 'POST' });
      setSessionUser(res.user);
      await refreshPortfolio();
      if (res.leveledUp) soundEngine.playLevelUp();
      else soundEngine.playReward();
      notify(
        'success',
        'Daily reward claimed',
        `+${formatCurrency(res.reward.cashBonus)} virtual cash · +${res.reward.xpBonus} XP`,
      );
    } catch (err) {
      soundEngine.playError();
      notify('error', 'Reward unavailable', err instanceof Error ? err.message : undefined);
    } finally {
      setClaiming(false);
    }
  };

  const openTrade = (symbol: string) => {
    setSelectedSymbol(symbol);
    navigate('/terminal');
  };

  const summary = portfolio?.summary;
  const totalReturnUp = (summary?.totalReturn ?? 0) >= 0;
  const unlockedCount = achievements.filter((a) => a.unlocked).length;

  return (
    <div className="space-y-6">
      {/* Welcome header & XP progress */}
      <section className="surface-panel rounded-xl p-5 lg:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-center gap-4 min-w-0">
          <Avatar username={user?.username ?? 'Trader'} src={user?.avatarUrl} color={user?.avatarColor} size={52} />
          <div className="min-w-0">
            <h2 className="font-display text-lg sm:text-xl lg:text-2xl font-semibold leading-snug">
              Welcome back, {user?.username}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>Level {levelInfo?.level ?? user?.level ?? 1} · {levelInfo?.title ?? 'Beginner Trader'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{user?.xp ?? 0} XP</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Flame className="w-3.5 h-3.5 text-amber-400" />
                {user?.streakDays ?? 1} day streak
              </span>
            </p>
            <div className="mt-3 flex items-center gap-3 max-w-sm">
              <div className="flex-1 h-2 rounded-full bg-slate-800/80 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-blue-500 to-violet-500 transition-all duration-300"
                  style={{ width: `${levelInfo?.progressPercent ?? 0}%` }}
                />
              </div>
              <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)] whitespace-nowrap">
                {levelInfo?.nextLevelMinXp ? `${levelInfo.xpToNext} XP left` : 'Max level'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={dailyClaimed || claiming}
            onClick={() => void handleClaimDaily()}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              dailyClaimed
                ? 'bg-[var(--bg-elevated)] text-[var(--text-muted)] cursor-not-allowed'
                : 'bg-violet-600 hover:bg-violet-500 text-white'
            }`}
          >
            <Gift className="w-4 h-4" />
            <span>{dailyClaimed ? 'Daily claimed' : claiming ? 'Claiming...' : 'Claim daily reward'}</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/terminal')}
            className="inline-flex items-center px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors whitespace-nowrap"
          >
            Open terminal
          </button>
        </div>
      </section>

      {/* 4-column KPI strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-panel rounded-xl p-4 lg:p-5">
          <div className="text-xs text-[var(--text-muted)]">Total Portfolio Value</div>
          <div className="mt-2 font-mono text-xl lg:text-2xl font-semibold tabular-nums">
            {formatCurrency(summary?.totalValue ?? user?.cashBalance ?? 10000)}
          </div>
        </div>
        <div className="surface-panel rounded-xl p-4 lg:p-5">
          <div className="text-xs text-[var(--text-muted)]">Available Cash</div>
          <div className="mt-2 font-mono text-xl lg:text-2xl font-semibold tabular-nums">
            {formatCurrency(summary?.cashBalance ?? user?.cashBalance ?? 10000)}
          </div>
        </div>
        <div className="surface-panel rounded-xl p-4 lg:p-5">
          <div className="text-xs text-[var(--text-muted)]">Total Return</div>
          <div
            className={`mt-2 font-mono text-xl lg:text-2xl font-semibold tabular-nums flex items-center gap-1.5 ${
              totalReturnUp ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {totalReturnUp ? <TrendingUp className="w-4 h-4 shrink-0" /> : <TrendingDown className="w-4 h-4 shrink-0" />}
            <span>{formatSignedPct(summary?.totalReturnPct ?? 0)}</span>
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
      </section>

      {/* Main split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Market Overview & Recent Trades */}
        <div className="lg:col-span-7 space-y-6">
          <section className="surface-panel rounded-xl overflow-hidden">
            <div className="px-5 py-4 flex items-center justify-between hairline-b">
              <h3 className="font-display text-base font-semibold">Simulated market overview</h3>
              <button
                type="button"
                onClick={() => navigate('/markets')}
                className="text-xs font-medium text-blue-400 hover:text-blue-300"
              >
                View all
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {assets.slice(0, 6).map((a) => {
                    const up = a.changePct >= 0;
                    return (
                      <tr
                        key={a.id}
                        onClick={() => openTrade(a.symbol)}
                        className="hover:bg-white/[0.03] transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-4 sm:px-5">
                          <div className="font-mono font-medium">{a.symbol}</div>
                          <div className="text-xs text-[var(--text-muted)] truncate max-w-[130px] sm:max-w-[180px]">{a.name}</div>
                        </td>
                        <td className="py-3 px-2 sm:px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          {formatAssetPrice(a.currentPrice, a.category)}
                        </td>
                        <td
                          className={`py-3 px-4 sm:px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                            up ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {formatSignedPct(a.changePct)}
                        </td>
                        <td className="hidden sm:table-cell py-3 px-5 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openTrade(a.symbol);
                            }}
                            className="px-3 py-1 rounded-md bg-blue-600/15 hover:bg-blue-600/30 text-blue-300 text-xs font-medium transition-colors"
                          >
                            Trade
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="surface-panel rounded-xl overflow-hidden">
            <div className="px-5 py-4 flex items-center justify-between hairline-b">
              <h3 className="font-display text-base font-semibold">Recent trades</h3>
              <button
                type="button"
                onClick={() => navigate('/history')}
                className="text-xs font-medium text-blue-400 hover:text-blue-300"
              >
                Full history
              </button>
            </div>
            {trades.length === 0 ? (
              <div className="p-8 text-center text-sm text-[var(--text-muted)]">
                No simulated trades executed yet. Open the Trading Terminal to place your first order.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {trades.map((t) => (
                      <tr key={t.id}>
                        <td className="py-3 px-5 font-mono font-medium">{t.symbol}</td>
                        <td className={`py-3 px-3 capitalize font-medium ${t.side === 'buy' ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {t.side}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                          {t.quantity}
                        </td>
                        <td className="py-3 px-5 text-right font-mono tabular-nums">
                          {formatCurrency(t.totalValue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        {/* Active Missions & Achievement Showcase */}
        <div className="lg:col-span-5 space-y-6">
          <section className="surface-panel rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-base font-semibold">Active missions</h3>
              <button
                type="button"
                onClick={() => navigate('/missions')}
                className="text-xs font-medium text-blue-400 hover:text-blue-300"
              >
                All missions
              </button>
            </div>
            <div className="space-y-4">
              {missions.map((m) => {
                const pct = Math.min(100, Math.round((m.progress / m.targetValue) * 100));
                return (
                  <div key={m.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium truncate">{m.title}</span>
                      <span className="text-xs font-mono tabular-nums text-blue-400 shrink-0">
                        +{m.xpReward} XP
                      </span>
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {m.progress}/{m.targetValue} completed · {m.claimed ? 'Claimed' : m.completed ? 'Ready to claim' : m.kind}
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-800/80 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${m.completed ? 'bg-emerald-500' : 'bg-blue-500'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="surface-panel rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-base font-semibold">Achievements</h3>
              <button
                type="button"
                onClick={() => navigate('/achievements')}
                className="text-xs font-medium text-blue-400 hover:text-blue-300"
              >
                {unlockedCount}/{achievements.length || 8} unlocked
              </button>
            </div>
            <div className="space-y-3">
              {achievements.slice(0, 4).map((a) => (
                <div key={a.id} className="flex items-center gap-3">
                  <span
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      a.unlocked ? 'bg-violet-600/20 text-violet-300' : 'bg-white/5 text-[var(--text-muted)]'
                    }`}
                  >
                    <Award className="w-4 h-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className={`text-sm font-medium truncate ${a.unlocked ? '' : 'text-[var(--text-muted)]'}`}>
                      {a.title}
                    </div>
                    <div className="text-xs text-[var(--text-muted)] truncate">{a.description}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
