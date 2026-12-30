import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Database, Download, ShieldCheck, Upload } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest, formatAssetPrice, formatCurrency } from '../lib/api';
import type { UserProfile } from '../types';

type AdminTab = 'overview' | 'users' | 'assets' | 'gamification' | 'settings' | 'backup';

interface AdminOverviewData {
  stats: {
    totalUsers: number;
    totalTrades: number;
    totalAssets: number;
    totalMissions: number;
    totalAchievements: number;
  };
  recentTrades: {
    id: number;
    username: string;
    symbol: string;
    side: string;
    quantity: number;
    price: number;
    totalValue: number;
    realizedPnl: number;
    createdAt: string;
  }[];
  settings: Record<string, string>;
}

interface AdminAsset {
  id: number;
  symbol: string;
  name: string;
  category: string;
  currentPrice: number;
  volatility: number;
  sector: string;
  isActive: boolean;
}

interface AdminMission {
  id: number;
  code: string;
  title: string;
  kind: string;
  xpReward: number;
  cashReward: number;
  isActive: boolean;
}

interface AdminAchievement {
  id: number;
  code: string;
  title: string;
  xpReward: number;
  isActive: boolean;
}

export function AdminPage() {
  const { user, adminStatus, setSessionUser, refreshSession, refreshMarket, notify } = useApp();
  const [passcode, setPasscode] = useState('');
  const [elevating, setElevating] = useState(false);
  const [tab, setTab] = useState<AdminTab>('overview');

  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [assetsList, setAssetsList] = useState<AdminAsset[]>([]);
  const [missionsList, setMissionsList] = useState<AdminMission[]>([]);
  const [achList, setAchList] = useState<AdminAchievement[]>([]);
  const [settingsForm, setSettingsForm] = useState<Record<string, string>>({});
  const [newAsset, setNewAsset] = useState({
    symbol: '',
    name: '',
    category: 'stock',
    price: '120',
    volatility: '0.02',
    sector: 'Technology',
    description: 'Custom simulated trading asset.',
  });

  const isAdmin = user?.role === 'admin';

  const loadAll = async () => {
    try {
      const [ov, us, as, gm] = await Promise.all([
        apiRequest<AdminOverviewData>('/api/admin/overview'),
        apiRequest<{ users: UserProfile[] }>('/api/admin/users'),
        apiRequest<{ assets: AdminAsset[] }>('/api/admin/assets'),
        apiRequest<{ missions: AdminMission[]; achievements: AdminAchievement[] }>('/api/admin/missions'),
      ]);
      setOverview(ov);
      setSettingsForm(ov.settings);
      setUsersList(us.users);
      setAssetsList(as.assets);
      setMissionsList(gm.missions);
      setAchList(gm.achievements);
    } catch (err) {
      notify('error', 'Failed to load admin console', err instanceof Error ? err.message : undefined);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      void loadAll();
    }
  }, [isAdmin]);

  const handleAdminElevate = async (e: FormEvent) => {
    e.preventDefault();
    setElevating(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/admin-access', {
        method: 'POST',
        body: JSON.stringify({ passcode }),
      });
      setSessionUser(res.user, res.token);
      await refreshSession();
      setPasscode('');
      notify('success', 'Administrator access enabled');
    } catch (err) {
      notify('error', 'Verification failed', err instanceof Error ? err.message : undefined);
    } finally {
      setElevating(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="max-w-md mx-auto py-12">
        <div className="surface-panel rounded-2xl p-7 space-y-5">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-blue-600/20 text-blue-300 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-semibold">Administrator Access</h2>
              <p className="text-xs text-[var(--text-muted)]">Protected by role-based access control</p>
            </div>
          </div>

          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            {adminStatus.envConfigured
              ? 'Enter the server administrator passcode configured in your environment to unlock the admin console.'
              : adminStatus.claimed
                ? 'Enter the administrator passcode created during first-run setup to access platform controls.'
                : 'No administrator passcode has been set yet. Choose a strong passcode (8+ characters) to claim first-run admin setup for this instance.'}
          </p>

          <form onSubmit={handleAdminElevate} className="space-y-4">
            <div>
              <label htmlFor="admin-passcode" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Administrator passcode
              </label>
              <input
                id="admin-passcode"
                type="password"
                required
                minLength={8}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-sm focus:outline-none focus:border-blue-500"
              />
            </div>
            <button
              type="submit"
              disabled={elevating}
              className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-medium"
            >
              {elevating
                ? 'Verifying...'
                : adminStatus.envConfigured || adminStatus.claimed
                  ? 'Unlock admin panel'
                  : 'Claim admin setup'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const toggleUserActive = async (u: UserProfile) => {
    try {
      await apiRequest(`/api/admin/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !u.isActive }),
      });
      await loadAll();
      notify('success', `${u.username} ${u.isActive ? 'suspended' : 'reactivated'}`);
    } catch (err) {
      notify('error', 'Update failed', err instanceof Error ? err.message : undefined);
    }
  };

  const resetUserBalance = async (u: UserProfile) => {
    try {
      const startBal = Number(settingsForm['starting_balance'] ?? 10000);
      await apiRequest(`/api/admin/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ cashBalance: startBal }),
      });
      await loadAll();
      notify('success', `Reset ${u.username}'s virtual cash to ${formatCurrency(startBal)}`);
    } catch {
      notify('error', 'Balance reset failed');
    }
  };

  const updateAssetPrice = async (a: AdminAsset, deltaPct: number) => {
    const nextPrice = Math.max(0.05, Number((a.currentPrice * (1 + deltaPct)).toFixed(a.category === 'forex' ? 4 : 2)));
    try {
      await apiRequest(`/api/admin/assets/${a.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ currentPrice: nextPrice }),
      });
      await loadAll();
      await refreshMarket();
      notify('success', `Updated ${a.symbol} simulated price`);
    } catch {
      notify('error', 'Failed to update price');
    }
  };

  const handleCreateAsset = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/assets', {
        method: 'POST',
        body: JSON.stringify({
          symbol: newAsset.symbol.trim().toUpperCase(),
          name: newAsset.name.trim(),
          category: newAsset.category,
          price: Number(newAsset.price),
          volatility: Number(newAsset.volatility),
          sector: newAsset.sector.trim(),
          description: newAsset.description.trim(),
        }),
      });
      setNewAsset({ ...newAsset, symbol: '', name: '' });
      await loadAll();
      await refreshMarket();
      notify('success', 'Simulated asset created');
    } catch (err) {
      notify('error', 'Could not create asset', err instanceof Error ? err.message : undefined);
    }
  };

  const saveSettings = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify(settingsForm),
      });
      notify('success', 'Game settings saved');
      await loadAll();
    } catch {
      notify('error', 'Could not save settings');
    }
  };

  const handleRestoreFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await apiRequest<{ restoredSettings: number }>('/api/admin/restore', {
        method: 'POST',
        body: JSON.stringify(parsed),
      });
      notify('success', 'Backup restored', `${res.restoredSettings} game settings applied.`);
      await loadAll();
    } catch (err) {
      notify('error', 'Invalid backup file', err instanceof Error ? err.message : undefined);
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Admin sub-navigation */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)]">
        {(
          [
            ['overview', 'Overview'],
            ['users', 'Users'],
            ['assets', 'Assets'],
            ['gamification', 'Missions & Badges'],
            ['settings', 'Game Settings'],
            ['backup', 'Backup & Restore'],
          ] as [AdminTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
              tab === id ? 'bg-blue-600 text-white' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'overview' && overview && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            {[
              ['Registered Users', overview.stats.totalUsers],
              ['Total Trades', overview.stats.totalTrades],
              ['Simulated Assets', overview.stats.totalAssets],
              ['Active Missions', overview.stats.totalMissions],
              ['Achievements', overview.stats.totalAchievements],
            ].map(([label, val]) => (
              <div key={String(label)} className="surface-panel rounded-xl p-4">
                <div className="text-xs text-[var(--text-muted)]">{label}</div>
                <div className="mt-2 font-mono text-2xl font-semibold tabular-nums">{val}</div>
              </div>
            ))}
          </div>

          <section className="surface-panel rounded-xl overflow-hidden">
            <div className="px-5 py-4 hairline-b">
              <h3 className="font-display text-base font-semibold">Recent platform trading activity</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="hairline-b text-left text-xs text-[var(--text-muted)]">
                    <th className="py-3 px-5 font-medium">Trader</th>
                    <th className="py-3 px-4 font-medium">Asset</th>
                    <th className="py-3 px-4 font-medium">Side</th>
                    <th className="py-3 px-4 font-medium text-right">Value</th>
                    <th className="py-3 px-5 font-medium text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {overview.recentTrades.map((t) => (
                    <tr key={t.id}>
                      <td className="py-2.5 px-5">{t.username}</td>
                      <td className="py-2.5 px-4 font-mono">{t.symbol}</td>
                      <td className={`py-2.5 px-4 capitalize ${t.side === 'buy' ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {t.side}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatCurrency(t.totalValue)}</td>
                      <td className="py-2.5 px-5 text-right text-xs font-mono text-[var(--text-muted)]">
                        {new Date(t.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === 'users' && (
        <section className="surface-panel rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="hairline-b text-left text-xs text-[var(--text-muted)]">
                  <th className="py-3 px-5 font-medium">Username</th>
                  <th className="py-3 px-4 font-medium">Role</th>
                  <th className="py-3 px-4 font-medium text-right">Cash</th>
                  <th className="py-3 px-4 font-medium text-right">XP / Level</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {usersList.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 px-5">
                      <div className="font-medium">{u.username}</div>
                      <div className="text-xs text-[var(--text-muted)]">{u.email}</div>
                    </td>
                    <td className="py-3 px-4 capitalize text-xs">{u.role}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{formatCurrency(u.cashBalance)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {u.xp} XP · L{u.level}
                    </td>
                    <td className={`py-3 px-4 text-xs ${u.isActive ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {u.isActive ? 'Active' : 'Suspended'}
                    </td>
                    <td className="py-3 px-5 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void resetUserBalance(u)}
                        className="px-2.5 py-1 rounded bg-white/5 hover:bg-white/10 text-xs"
                      >
                        Reset cash
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleUserActive(u)}
                        className="px-2.5 py-1 rounded bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 text-xs"
                      >
                        {u.isActive ? 'Suspend' : 'Restore'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'assets' && (
        <div className="space-y-6">
          <form onSubmit={handleCreateAsset} className="surface-panel rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Symbol</label>
              <input
                required
                value={newAsset.symbol}
                onChange={(e) => setNewAsset({ ...newAsset, symbol: e.target.value })}
                placeholder="NOVA"
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-sm font-mono uppercase"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs text-[var(--text-muted)] mb-1">Instrument name</label>
              <input
                required
                value={newAsset.name}
                onChange={(e) => setNewAsset({ ...newAsset, name: e.target.value })}
                placeholder="Nova Grid Systems"
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Category</label>
              <select
                value={newAsset.category}
                onChange={(e) => setNewAsset({ ...newAsset, category: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-sm"
              >
                <option value="stock">Stock</option>
                <option value="crypto">Crypto</option>
                <option value="forex">Forex</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Base Price</label>
              <input
                required
                type="number"
                step="any"
                value={newAsset.price}
                onChange={(e) => setNewAsset({ ...newAsset, price: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-sm font-mono"
              />
            </div>
            <button
              type="submit"
              className="py-2 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium"
            >
              Add asset
            </button>
          </form>

          <section className="surface-panel rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="hairline-b text-left text-xs text-[var(--text-muted)]">
                    <th className="py-3 px-5 font-medium">Symbol</th>
                    <th className="py-3 px-4 font-medium">Category</th>
                    <th className="py-3 px-4 font-medium text-right">Current Price</th>
                    <th className="py-3 px-4 font-medium text-right">Volatility</th>
                    <th className="py-3 px-5 font-medium text-right">Price nudge</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {assetsList.map((a) => (
                    <tr key={a.id}>
                      <td className="py-3 px-5 font-mono font-medium">{a.symbol}</td>
                      <td className="py-3 px-4 capitalize text-xs text-[var(--text-secondary)]">{a.category}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {formatAssetPrice(a.currentPrice, a.category)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[var(--text-muted)]">
                        {(a.volatility * 100).toFixed(2)}%
                      </td>
                      <td className="py-3 px-5 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => void updateAssetPrice(a, -0.05)}
                          className="px-2.5 py-1 rounded bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 text-xs font-mono"
                        >
                          -5%
                        </button>
                        <button
                          type="button"
                          onClick={() => void updateAssetPrice(a, 0.05)}
                          className="px-2.5 py-1 rounded bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-300 text-xs font-mono"
                        >
                          +5%
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === 'gamification' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="surface-panel rounded-xl overflow-hidden">
            <div className="px-5 py-4 hairline-b">
              <h3 className="font-display text-base font-semibold">Missions</h3>
            </div>
            <div className="divide-y divide-[var(--border-hairline)]">
              {missionsList.map((m) => (
                <div key={m.id} className="px-5 py-3.5 flex items-center justify-between gap-3 text-sm">
                  <div>
                    <div className="font-medium">{m.title}</div>
                    <div className="text-xs text-[var(--text-muted)] capitalize">
                      {m.kind} · +{m.xpReward} XP · +{formatCurrency(m.cashReward)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/admin/missions/${m.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ isActive: !m.isActive }),
                      });
                      await loadAll();
                    }}
                    className={`px-3 py-1 rounded text-xs ${
                      m.isActive ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/5 text-[var(--text-muted)]'
                    }`}
                  >
                    {m.isActive ? 'Active' : 'Disabled'}
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section className="surface-panel rounded-xl overflow-hidden">
            <div className="px-5 py-4 hairline-b">
              <h3 className="font-display text-base font-semibold">Achievements</h3>
            </div>
            <div className="divide-y divide-[var(--border-hairline)]">
              {achList.map((a) => (
                <div key={a.id} className="px-5 py-3.5 flex items-center justify-between gap-3 text-sm">
                  <div>
                    <div className="font-medium">{a.title}</div>
                    <div className="text-xs text-[var(--text-muted)]">+{a.xpReward} XP</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/admin/achievements/${a.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ isActive: !a.isActive }),
                      });
                      await loadAll();
                    }}
                    className={`px-3 py-1 rounded text-xs ${
                      a.isActive ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/5 text-[var(--text-muted)]'
                    }`}
                  >
                    {a.isActive ? 'Active' : 'Disabled'}
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {tab === 'settings' && (
        <form onSubmit={saveSettings} className="surface-panel rounded-xl p-6 max-w-xl space-y-4">
          <h3 className="font-display text-base font-semibold">Platform simulation settings</h3>
          {[
            ['starting_balance', 'Starting Virtual Balance ($)'],
            ['trade_fee_rate', 'Simulated Fee Rate (e.g. 0.001 = 0.1%)'],
            ['daily_reward_base_cash', 'Daily Reward Base Cash ($)'],
            ['daily_reward_base_xp', 'Daily Reward Base XP'],
            ['daily_trade_xp_cap', 'Daily Trading XP Cap'],
            ['maintenance_banner', 'Optional Announcement Banner'],
          ].map(([key, label]) => (
            <div key={key}>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">{label}</label>
              <input
                value={settingsForm[key] ?? ''}
                onChange={(e) => setSettingsForm({ ...settingsForm, [key]: e.target.value })}
                className="w-full px-3.5 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-sm font-mono"
              />
            </div>
          ))}
          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium"
          >
            Save settings
          </button>
        </form>
      )}

      {tab === 'backup' && (
        <div className="max-w-xl space-y-5">
          <section className="surface-panel rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-3">
              <Database className="w-5 h-5 text-blue-400" />
              <h3 className="font-display text-base font-semibold">Database Backup Export</h3>
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Exports a sanitized JSON snapshot of PostgreSQL tables (users without password hashes,
              simulated assets, positions, trades, missions, achievements, reward logs, and game settings).
            </p>
            <a
              href="/api/admin/backup"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium"
            >
              <Download className="w-4 h-4" />
              <span>Export backup JSON</span>
            </a>
          </section>

          <section className="surface-panel rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-3">
              <Upload className="w-5 h-5 text-violet-400" />
              <h3 className="font-display text-base font-semibold">Restore Settings Snapshot</h3>
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Upload a previously exported backup JSON file to restore validated simulation settings safely.
            </p>
            <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--bg-elevated)] hover:bg-white/10 text-sm font-medium cursor-pointer">
              <Upload className="w-4 h-4" />
              <span>Choose backup file</span>
              <input type="file" accept=".json,application/json" onChange={handleRestoreFile} className="hidden" />
            </label>
          </section>
        </div>
      )}
    </div>
  );
}
