import { useState, type ReactNode } from 'react';
import {
  Award,
  BarChart3,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Compass,
  Gift,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  Trophy,
  User as UserIcon,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BrandLogo } from './BrandLogo';
import { Avatar } from './Avatar';

interface NavItem {
  path: string;
  label: string;
  icon: typeof LayoutDashboard;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/terminal', label: 'Trading Terminal', icon: BarChart3 },
  { path: '/markets', label: 'Market Explorer', icon: Compass },
  { path: '/portfolio', label: 'Portfolio', icon: Briefcase },
  { path: '/history', label: 'Trade History', icon: History },
  { path: '/missions', label: 'Missions & Rewards', icon: Gift },
  { path: '/achievements', label: 'Achievements', icon: Award },
  { path: '/leaderboard', label: 'Leaderboard', icon: Trophy },
  { path: '/profile', label: 'Profile', icon: UserIcon },
  { path: '/settings', label: 'Settings', icon: Settings },
  { path: '/admin', label: 'Admin Panel', icon: ShieldCheck },
];

export function AppShell({ children }: { children: ReactNode }) {
  const {
    route,
    navigate,
    user,
    levelInfo,
    soundEnabled,
    theme,
    toggleSound,
    toggleTheme,
    logout,
    maintenanceBanner,
  } = useApp();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (path: string) => {
    setMobileOpen(false);
    navigate(path);
  };

  const activeTitle =
    NAV_ITEMS.find((i) => i.path === route)?.label ?? 'REQUNEX Simulator';

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-[var(--bg-surface)] hairline-r transition-all duration-200 ${
          collapsed ? 'w-[76px]' : 'w-[248px]'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between hairline-b">
          <button
            type="button"
            onClick={() => handleNav('/dashboard')}
            className="text-left focus-visible:outline-2 focus-visible:outline-blue-500 rounded-md"
            aria-label="Go to Dashboard"
          >
            <BrandLogo compact={collapsed} size={26} />
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/5 transition-colors"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 py-4 px-2.5 space-y-0.5 overflow-y-auto" aria-label="Workspace navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = route === item.path;
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => handleNav(item.path)}
                title={collapsed ? item.label : undefined}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-600/15 text-blue-400 dark:text-blue-300'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/5'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="p-3 hairline-t space-y-3">
          {!collapsed && user && (
            <div className="px-2 py-2 rounded-lg bg-[var(--bg-elevated)]">
              <div className="flex items-center gap-2.5">
                <Avatar username={user.username} src={user.avatarUrl} color={user.avatarColor} size={32} />
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">{user.username}</div>
                  <div className="text-xs text-[var(--text-muted)] truncate">
                    Level {levelInfo?.level ?? user.level} · {levelInfo?.title ?? 'Trader'}
                  </div>
                </div>
              </div>
              <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-800/80 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-blue-500 to-violet-500 transition-all duration-300"
                  style={{ width: `${levelInfo?.progressPercent ?? 0}%` }}
                />
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => void logout()}
            className="w-full flex items-center justify-center lg:justify-start gap-3 px-3 py-2 rounded-lg text-sm text-[var(--text-secondary)] hover:text-rose-400 hover:bg-rose-500/10 transition-colors whitespace-nowrap"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Sign out</span>}
          </button>

          {!collapsed && (
            <div className="px-2 text-[11px] text-[var(--text-muted)]">
              Powered by REQUNEXLABS
            </div>
          )}
        </div>
      </aside>

      {/* Mobile slide-over navigation */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 bg-black/70"
          />
          <aside className="relative z-10 w-[264px] max-w-[82vw] h-full bg-[var(--bg-surface)] flex flex-col hairline-r">
            <div className="h-14 px-4 flex items-center justify-between hairline-b">
              <BrandLogo size={24} />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close sidebar"
                className="p-2 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 py-3 px-2 space-y-0.5 overflow-y-auto" aria-label="Mobile navigation">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = route === item.path;
                return (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => handleNav(item.path)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                      active
                        ? 'bg-blue-600/15 text-blue-400'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/5'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-3 hairline-t">
              <button
                type="button"
                onClick={() => void logout()}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-rose-400 hover:bg-rose-500/10"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main viewport column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 lg:h-16 px-4 lg:px-6 flex items-center justify-between gap-4 bg-[var(--bg-surface)] hairline-b sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-display text-base lg:text-lg font-semibold truncate">
              {activeTitle}
            </h1>
            <span className="hidden sm:inline text-xs text-[var(--text-muted)] whitespace-nowrap">
              · Simulated market data
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void toggleSound()}
              aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
              title={soundEnabled ? 'Sound effects on' : 'Sound effects off'}
              className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/5 transition-colors"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-blue-400" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => void toggleTheme()}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
              className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/5 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => handleNav('/terminal')}
              className="hidden sm:inline-flex items-center px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              Trade now
            </button>
          </div>
        </header>

        {maintenanceBanner && (
          <div className="px-4 lg:px-6 py-2 bg-amber-500/10 border-b border-amber-500/20 text-amber-300 text-xs">
            Notice: {maintenanceBanner}
          </div>
        )}

        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
