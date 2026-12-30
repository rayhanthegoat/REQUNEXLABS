import { useState, type FormEvent } from 'react';
import { useApp } from '../context/AppContext';
import { apiRequest, formatCurrency } from '../lib/api';
import { Avatar } from '../components/Avatar';
import type { UserProfile } from '../types';

const AVATAR_PRESETS = [
  { label: 'Portrait 1', url: '/src/assets/images/trader_avatar_1_1798617433693.jpg' },
  { label: 'Portrait 2', url: '/src/assets/images/trader_avatar_2_1798617435760.jpg' },
  { label: 'Portrait 3', url: '/src/assets/images/trader_avatar_3_1798617436430.jpg' },
];

const ACCENT_COLORS = ['#2f6bff', '#7c4dff', '#0ea5e9', '#10b981', '#6366f1'];

export function ProfilePage() {
  const { user, levelInfo, setSessionUser, notify } = useApp();
  const [username, setUsername] = useState(user?.username ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(user?.avatarUrl ?? null);
  const [avatarColor, setAvatarColor] = useState(user?.avatarColor ?? '#2f6bff');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ username, bio, avatarUrl, avatarColor }),
      });
      setSessionUser(res.user);
      notify('success', 'Profile updated');
    } catch (err) {
      notify('error', 'Could not save profile', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <section className="surface-panel rounded-xl p-6 flex items-center gap-5">
        <Avatar username={username || 'Trader'} src={avatarUrl} color={avatarColor} size={68} />
        <div>
          <h2 className="font-display text-2xl font-semibold">{user?.username}</h2>
          <p className="text-sm text-[var(--text-secondary)]">
            {user?.email} · Level {levelInfo?.level ?? user?.level} ({levelInfo?.title ?? 'Beginner Trader'})
          </p>
          <p className="text-xs text-[var(--text-muted)] mt-1 font-mono tabular-nums">
            Role: {user?.role} · Realized P&amp;L: {formatCurrency(user?.totalRealizedPnl ?? 0)}
          </p>
        </div>
      </section>

      <form onSubmit={handleSave} className="surface-panel rounded-xl p-6 space-y-5">
        <h3 className="font-display text-base font-semibold">Edit profile</h3>

        <div>
          <label htmlFor="prof-username" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
            Username
          </label>
          <input
            id="prof-username"
            type="text"
            required
            minLength={3}
            maxLength={24}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-sm focus:outline-none focus:border-blue-500"
          />
        </div>

        <div>
          <label htmlFor="prof-bio" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
            Short bio
          </label>
          <textarea
            id="prof-bio"
            rows={3}
            maxLength={240}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Describe your simulated trading approach..."
            className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-sm focus:outline-none focus:border-blue-500 resize-none"
          />
        </div>

        <div>
          <span className="block text-xs font-medium text-[var(--text-secondary)] mb-2">Profile picture</span>
          <div className="flex flex-wrap items-center gap-3">
            {AVATAR_PRESETS.map((preset) => (
              <button
                key={preset.url}
                type="button"
                onClick={() => setAvatarUrl(preset.url)}
                className={`rounded-full p-0.5 border-2 transition-colors ${
                  avatarUrl === preset.url ? 'border-blue-500' : 'border-transparent hover:border-white/25'
                }`}
                aria-label={`Select ${preset.label}`}
              >
                <img
                  src={preset.url}
                  alt={preset.label}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-full object-cover"
                />
              </button>
            ))}
            <button
              type="button"
              onClick={() => setAvatarUrl(null)}
              className={`px-3 py-2 rounded-lg text-xs border ${
                avatarUrl === null ? 'border-blue-500 text-blue-300' : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'
              }`}
            >
              Use initials
            </button>
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-[var(--text-secondary)] mb-2">Initials accent color</span>
          <div className="flex items-center gap-2.5">
            {ACCENT_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Select color ${hex}`}
                onClick={() => setAvatarColor(hex)}
                style={{ backgroundColor: hex }}
                className={`w-7 h-7 rounded-full border-2 ${
                  avatarColor === hex ? 'border-white scale-110' : 'border-transparent'
                } transition-transform`}
              />
            ))}
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-medium transition-colors"
          >
            {saving ? 'Saving...' : 'Save changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
