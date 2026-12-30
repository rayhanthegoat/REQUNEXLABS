import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { apiRequest, setAuthToken } from '../lib/api';
import { signOutFirebase } from '../lib/firebase';
import { soundEngine } from '../lib/soundEngine';
import type {
  AdminStatus,
  LevelInfo,
  MarketAsset,
  PortfolioData,
  UserProfile,
} from '../types';

export interface ToastMessage {
  id: number;
  kind: 'success' | 'error' | 'info';
  title: string;
  detail?: string;
}

interface AppContextValue {
  route: string;
  navigate: (path: string) => void;
  user: UserProfile | null;
  levelInfo: LevelInfo | null;
  adminStatus: AdminStatus;
  authLoading: boolean;
  assets: MarketAsset[];
  marketNotice: string;
  tradeFeeRate: number;
  maintenanceBanner: string;
  portfolio: PortfolioData | null;
  selectedSymbol: string;
  setSelectedSymbol: (symbol: string) => void;
  soundEnabled: boolean;
  theme: 'dark' | 'light';
  toggleSound: () => Promise<void>;
  toggleTheme: () => Promise<void>;
  refreshSession: () => Promise<void>;
  refreshMarket: () => Promise<void>;
  refreshPortfolio: () => Promise<void>;
  setSessionUser: (user: UserProfile | null, token?: string | null) => void;
  logout: () => Promise<void>;
  demoLogin: () => Promise<void>;
  notify: (kind: ToastMessage['kind'], title: string, detail?: string) => void;
  dismissToast: (id: number) => void;
  toasts: ToastMessage[];
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [route, setRoute] = useState<string>(() => {
    if (typeof window === 'undefined') return '/';
    return window.location.pathname || '/';
  });
  const [user, setUser] = useState<UserProfile | null>(null);
  const [levelInfo, setLevelInfo] = useState<LevelInfo | null>(null);
  const [adminStatus, setAdminStatus] = useState<AdminStatus>({ envConfigured: false, claimed: false });
  const [authLoading, setAuthLoading] = useState(true);
  const [assets, setAssets] = useState<MarketAsset[]>([]);
  const [marketNotice, setMarketNotice] = useState('Simulated market prices for virtual trading education only.');
  const [tradeFeeRate, setTradeFeeRate] = useState(0.001);
  const [maintenanceBanner, setMaintenanceBanner] = useState('');
  const [portfolio, setPortfolio] = useState<PortfolioData | null>(null);
  const [selectedSymbol, setSelectedSymbol] = useState('RQN');
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((kind: ToastMessage['kind'], title: string, detail?: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, kind, title, detail }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const navigate = useCallback((path: string) => {
    const clean = path.startsWith('/') ? path : `/${path}`;
    if (window.location.pathname !== clean) {
      window.history.pushState({}, '', clean);
    }
    setRoute(clean);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPopState = () => setRoute(window.location.pathname || '/');
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Apply theme class to root <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.classList.remove('light');
    } else {
      root.classList.remove('dark');
      root.classList.add('light');
    }
  }, [theme]);

  useEffect(() => {
    soundEngine.setEnabled(soundEnabled);
  }, [soundEnabled]);

  const refreshMarket = useCallback(async () => {
    try {
      const data = await apiRequest<{
        assets: MarketAsset[];
        simulatedNotice: string;
        tradeFeeRate: number;
        maintenanceBanner: string;
      }>('/api/market');
      setAssets(data.assets);
      setMarketNotice(data.simulatedNotice);
      setTradeFeeRate(data.tradeFeeRate);
      setMaintenanceBanner(data.maintenanceBanner || '');
    } catch {
      // Quietly keep previous prices on transient refresh error
    }
  }, []);

  const refreshPortfolio = useCallback(async () => {
    try {
      const data = await apiRequest<PortfolioData>('/api/portfolio');
      setPortfolio(data);
      setLevelInfo(data.levelInfo);
    } catch {
      // User may be logged out
    }
  }, []);

  const setSessionUser = useCallback((nextUser: UserProfile | null, token?: string | null) => {
    if (token !== undefined) setAuthToken(token);
    setUser(nextUser);
    if (nextUser) {
      setSoundEnabled(Boolean(nextUser.soundEnabled));
      setTheme(nextUser.themePreference === 'light' ? 'light' : 'dark');
    } else {
      setPortfolio(null);
      setLevelInfo(null);
    }
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const res = await apiRequest<{
        user: UserProfile | null;
        levelInfo?: LevelInfo;
        adminStatus: AdminStatus;
      }>('/api/auth/me');
      setAdminStatus(res.adminStatus);
      if (res.user) {
        setUser(res.user);
        setSoundEnabled(Boolean(res.user.soundEnabled));
        setTheme(res.user.themePreference === 'light' ? 'light' : 'dark');
        setLevelInfo(res.levelInfo ?? null);
      } else {
        setUser(null);
        setLevelInfo(null);
      }
    } catch {
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const demoLogin = useCallback(async () => {
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/demo-login', {
        method: 'POST',
      });
      setSessionUser(res.user, res.token);
      notify('success', 'Demo sandbox ready', 'Trading with simulated virtual funds.');
      navigate('/dashboard');
    } catch (error) {
      notify('error', 'Unable to start demo', error instanceof Error ? error.message : undefined);
    }
  }, [navigate, notify, setSessionUser]);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    await signOutFirebase();
    setSessionUser(null, null);
    notify('info', 'Signed out');
    navigate('/');
  }, [navigate, notify, setSessionUser]);

  const toggleSound = useCallback(async () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    if (next) {
      soundEngine.setEnabled(true);
      soundEngine.playClick();
    }
    if (user) {
      try {
        await apiRequest('/api/settings/preferences', {
          method: 'PATCH',
          body: JSON.stringify({ soundEnabled: next }),
        });
      } catch {
        // non-blocking
      }
    }
  }, [soundEnabled, user]);

  const toggleTheme = useCallback(async () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (user) {
      try {
        await apiRequest('/api/settings/preferences', {
          method: 'PATCH',
          body: JSON.stringify({ themePreference: next }),
        });
      } catch {
        // non-blocking
      }
    }
  }, [theme, user]);

  // Initial load + ?autostart=1 support
  useEffect(() => {
    void refreshSession();
    void refreshMarket();

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      void apiRequest<{ token: string; user: UserProfile }>('/api/auth/demo-login', {
        method: 'POST',
      })
        .then((res) => {
          setSessionUser(res.user, res.token);
          navigate('/dashboard');
        })
        .catch(() => {
          // ignore if unavailable
        });
    }
  }, [navigate, refreshMarket, refreshSession, setSessionUser]);

  // Refresh portfolio when user changes
  useEffect(() => {
    if (user) {
      void refreshPortfolio();
    }
  }, [user?.id, refreshPortfolio]);

  // Gentle simulated market refresh interval (12s, server throttles DB ticks)
  useEffect(() => {
    const id = window.setInterval(() => {
      void refreshMarket();
      if (user) void refreshPortfolio();
    }, 12000);
    return () => clearInterval(id);
  }, [refreshMarket, refreshPortfolio, user]);

  const value = useMemo<AppContextValue>(
    () => ({
      route,
      navigate,
      user,
      levelInfo,
      adminStatus,
      authLoading,
      assets,
      marketNotice,
      tradeFeeRate,
      maintenanceBanner,
      portfolio,
      selectedSymbol,
      setSelectedSymbol,
      soundEnabled,
      theme,
      toggleSound,
      toggleTheme,
      refreshSession,
      refreshMarket,
      refreshPortfolio,
      setSessionUser,
      logout,
      demoLogin,
      notify,
      dismissToast,
      toasts,
    }),
    [
      route,
      navigate,
      user,
      levelInfo,
      adminStatus,
      authLoading,
      assets,
      marketNotice,
      tradeFeeRate,
      maintenanceBanner,
      portfolio,
      selectedSymbol,
      soundEnabled,
      theme,
      toggleSound,
      toggleTheme,
      refreshSession,
      refreshMarket,
      refreshPortfolio,
      setSessionUser,
      logout,
      demoLogin,
      notify,
      dismissToast,
      toasts,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
