import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, ArrowLeft, Play } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import { signInWithGooglePopup } from '../lib/firebase';
import { BrandLogo } from '../components/BrandLogo';
import type { UserProfile } from '../types';

function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  const { navigate } = useApp();
  return (
    <div className="min-h-screen bg-[#050811] text-[#eef2ff] flex flex-col justify-between p-5 lg:p-8">
      <div className="flex items-center justify-between max-w-5xl w-full mx-auto">
        <button type="button" onClick={() => navigate('/')} className="hover:opacity-90 transition-opacity">
          <BrandLogo size={26} />
        </button>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back home</span>
        </button>
      </div>

      <div className="w-full max-w-[420px] mx-auto my-10">
        <div className="surface-panel rounded-2xl p-7 lg:p-8">
          <h1 className="font-display text-2xl font-semibold text-white">{title}</h1>
          <p className="text-sm text-slate-400 mt-1.5 mb-6">{subtitle}</p>
          {children}
        </div>
      </div>

      <div className="text-center text-xs text-slate-500">
        Powered by REQUNEXLABS · Virtual simulation environment only
      </div>
    </div>
  );
}

export function LoginPage() {
  const { navigate, setSessionUser, demoLogin, notify } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, remember }),
      });
      setSessionUser(res.user, res.token);
      notify('success', `Welcome back, ${res.user.username}`);
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setSubmitting(true);
    try {
      const { idToken } = await signInWithGooglePopup();
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/google', {
        method: 'POST',
        body: JSON.stringify({ idToken }),
      });
      setSessionUser(res.user, res.token);
      notify('success', `Signed in as ${res.user.username}`);
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Sign in to REQUNEX"
      subtitle="Access your virtual portfolio, missions, and trading history."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div role="alert" className="px-3.5 py-2.5 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="login-email" className="block text-xs font-medium text-slate-300 mb-1.5">
            Email address
          </label>
          <input
            id="login-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full px-3.5 py-2.5 rounded-lg bg-[#070b15] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="login-password" className="text-xs font-medium text-slate-300">
              Password
            </label>
            <button
              type="button"
              onClick={() => navigate('/forgot-password')}
              className="text-xs text-blue-400 hover:text-blue-300"
            >
              Forgot password?
            </button>
          </div>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="w-full px-3.5 py-2.5 pr-10 rounded-lg bg-[#070b15] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-400 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
            className="rounded border-slate-600 accent-blue-600"
          />
          <span>Remember this device securely (HttpOnly cookie)</span>
        </label>

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-medium transition-colors"
        >
          {submitting ? 'Signing in...' : 'Sign in'}
        </button>
      </form>

      <div className="my-5 flex items-center gap-3 text-xs text-slate-500">
        <span className="flex-1 h-px bg-white/10" />
        <span>or</span>
        <span className="flex-1 h-px bg-white/10" />
      </div>

      <div className="space-y-2.5">
        <button
          type="button"
          onClick={() => void handleGoogleSignIn()}
          disabled={submitting}
          className="w-full py-2.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-sm font-medium text-white transition-colors"
        >
          Continue with Google
        </button>

        <button
          type="button"
          onClick={() => void demoLogin()}
          disabled={submitting}
          className="w-full py-2.5 rounded-lg bg-violet-600/15 hover:bg-violet-600/25 border border-violet-500/30 text-sm font-medium text-violet-200 inline-flex items-center justify-center gap-2 transition-colors"
        >
          <Play className="w-3.5 h-3.5" />
          <span>Demo Account · Simulated Funds</span>
        </button>
      </div>

      <p className="mt-6 text-center text-xs text-slate-400">
        New to REQUNEX?{' '}
        <button type="button" onClick={() => navigate('/register')} className="text-blue-400 hover:text-blue-300 font-medium">
          Create an account
        </button>
      </p>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { navigate, setSessionUser, notify } = useApp();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ username, email, password, remember: true }),
      });
      setSessionUser(res.user, res.token);
      notify('success', 'Account created', 'You received $10,000 in virtual starting funds.');
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Create your trading profile"
      subtitle="Start with $10,000 in virtual funds and progress from Level 1."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div role="alert" className="px-3.5 py-2.5 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="reg-username" className="block text-xs font-medium text-slate-300 mb-1.5">
            Username
          </label>
          <input
            id="reg-username"
            type="text"
            required
            minLength={3}
            maxLength={24}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="AlexTrader"
            className="w-full px-3.5 py-2.5 rounded-lg bg-[#070b15] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>

        <div>
          <label htmlFor="reg-email" className="block text-xs font-medium text-slate-300 mb-1.5">
            Email address
          </label>
          <input
            id="reg-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full px-3.5 py-2.5 rounded-lg bg-[#070b15] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>

        <div>
          <label htmlFor="reg-password" className="block text-xs font-medium text-slate-300 mb-1.5">
            Password (minimum 8 characters)
          </label>
          <div className="relative">
            <input
              id="reg-password"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a strong password"
              className="w-full px-3.5 py-2.5 pr-10 rounded-lg bg-[#070b15] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-medium transition-colors"
        >
          {submitting ? 'Creating account...' : 'Create account'}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-slate-400">
        Already have an account?{' '}
        <button type="button" onClick={() => navigate('/login')} className="text-blue-400 hover:text-blue-300 font-medium">
          Sign in
        </button>
      </p>
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  const { navigate } = useApp();
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setStatus('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{ ok: boolean; message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setStatus(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit reset request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Reset password"
      subtitle="Enter your registered email address to request a reset token."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div role="alert" className="px-3.5 py-2.5 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
            {error}
          </div>
        )}
        {status && (
          <div role="status" className="px-3.5 py-2.5 rounded-lg bg-blue-500/10 border border-blue-500/25 text-xs text-blue-200 leading-relaxed">
            {status}
          </div>
        )}

        <div>
          <label htmlFor="reset-email" className="block text-xs font-medium text-slate-300 mb-1.5">
            Email address
          </label>
          <input
            id="reset-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full px-3.5 py-2.5 rounded-lg bg-[#070b15] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-medium transition-colors"
        >
          {submitting ? 'Submitting...' : 'Request reset'}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-slate-400">
        Remembered your password?{' '}
        <button type="button" onClick={() => navigate('/login')} className="text-blue-400 hover:text-blue-300 font-medium">
          Back to sign in
        </button>
      </p>
    </AuthShell>
  );
}
