import { ArrowLeft } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BrandLogo } from '../components/BrandLogo';

export function NotFoundPage() {
  const { navigate, user } = useApp();
  return (
    <div className="min-h-screen bg-[#050811] text-white flex flex-col items-center justify-center p-6 text-center">
      <BrandLogo size={32} />
      <p className="mt-8 font-mono text-sm text-blue-400">404</p>
      <h1 className="mt-2 font-display text-3xl font-semibold">Page not found</h1>
      <p className="mt-2 text-sm text-slate-400 max-w-md">
        The route you requested does not exist inside REQUNEX Trading Simulator.
      </p>
      <button
        type="button"
        onClick={() => navigate(user ? '/dashboard' : '/')}
        className="mt-7 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{user ? 'Return to Dashboard' : 'Return home'}</span>
      </button>
    </div>
  );
}
