import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/AppShell';
import { BrandLogo } from './components/BrandLogo';
import { ToastStack } from './components/ToastStack';
import { LandingPage } from './pages/LandingPage';
import { ForgotPasswordPage, LoginPage, RegisterPage } from './pages/AuthPages';
import { DashboardPage } from './pages/DashboardPage';
import { TerminalPage } from './pages/TerminalPage';
import { MarketsPage } from './pages/MarketsPage';
import { PortfolioPage } from './pages/PortfolioPage';
import { HistoryPage } from './pages/HistoryPage';
import { MissionsPage } from './pages/MissionsPage';
import { AchievementsPage } from './pages/AchievementsPage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { ProfilePage } from './pages/ProfilePage';
import { SettingsPage } from './pages/SettingsPage';
import { AdminPage } from './pages/AdminPage';
import { NotFoundPage } from './pages/NotFoundPage';

const PROTECTED_ROUTES = new Set([
  '/dashboard',
  '/terminal',
  '/markets',
  '/portfolio',
  '/history',
  '/missions',
  '/achievements',
  '/profile',
  '/settings',
  '/admin',
]);

function RouterView() {
  const { route, user, authLoading } = useApp();

  if (route === '/') return <LandingPage />;
  if (route === '/login') return <LoginPage />;
  if (route === '/register') return <RegisterPage />;
  if (route === '/forgot-password') return <ForgotPasswordPage />;
  if (route === '/leaderboard') {
    return user ? (
      <AppShell>
        <LeaderboardPage />
      </AppShell>
    ) : (
      <LeaderboardPage />
    );
  }

  if (PROTECTED_ROUTES.has(route)) {
    if (authLoading) {
      return (
        <div className="min-h-screen bg-[#050811] flex flex-col items-center justify-center gap-4 text-slate-300">
          <BrandLogo size={32} />
          <div className="text-xs text-slate-400">Loading workspace...</div>
        </div>
      );
    }
    if (!user) {
      return <LoginPage />;
    }

    let page: React.ReactNode = <DashboardPage />;
    if (route === '/terminal') page = <TerminalPage />;
    else if (route === '/markets') page = <MarketsPage />;
    else if (route === '/portfolio') page = <PortfolioPage />;
    else if (route === '/history') page = <HistoryPage />;
    else if (route === '/missions') page = <MissionsPage />;
    else if (route === '/achievements') page = <AchievementsPage />;
    else if (route === '/profile') page = <ProfilePage />;
    else if (route === '/settings') page = <SettingsPage />;
    else if (route === '/admin') page = <AdminPage />;

    return <AppShell>{page}</AppShell>;
  }

  return <NotFoundPage />;
}

export default function App() {
  return (
    <AppProvider>
      <RouterView />
      <ToastStack />
    </AppProvider>
  );
}
