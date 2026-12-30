import { Download, Moon, Sun, Volume2, VolumeX } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function SettingsPage() {
  const { user, soundEnabled, theme, toggleSound, toggleTheme, logout } = useApp();

  return (
    <div className="max-w-2xl space-y-6">
      <section className="surface-panel rounded-xl divide-y divide-[var(--border-hairline)]">
        <div className="p-5 flex items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold">Sound effects</h3>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Optional subtle chimes for order executions, rewards, and level-ups. Disabled by default.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void toggleSound()}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium whitespace-nowrap ${
              soundEnabled ? 'bg-blue-600 text-white' : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            <span>{soundEnabled ? 'Enabled' : 'Muted'}</span>
          </button>
        </div>

        <div className="p-5 flex items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold">Interface theme</h3>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Choose between the flagship dark navy interface and high-contrast light mode.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void toggleTheme()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--bg-elevated)] hover:bg-white/10 text-xs font-medium whitespace-nowrap"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span>Switch to {theme === 'dark' ? 'Light' : 'Dark'}</span>
          </button>
        </div>

        <div className="p-5 flex items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold">Source code package</h3>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Download the complete GitHub-ready REQUNEX Trading Simulator archive without secrets or node_modules.
            </p>
          </div>
          <a
            href="/api/downloads/project-zip"
            download="REQUNEXLABS-Trading-Simulator-Demo.zip"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Download ZIP</span>
          </a>
        </div>
      </section>

      <section className="surface-panel rounded-xl p-5 flex items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-base font-semibold">Session</h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Signed in as {user?.email} ({user?.isDemo ? 'demo sandbox' : 'registered account'}).
          </p>
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          className="px-4 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-medium"
        >
          Sign out
        </button>
      </section>
    </div>
  );
}
