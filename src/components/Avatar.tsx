import { useState } from 'react';

export function Avatar({
  username,
  src,
  color = '#2f6bff',
  size = 36,
}: {
  username: string;
  src?: string | null;
  color?: string;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  const initials = (username || 'TR')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 2)
    .toUpperCase();

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={`${username} avatar`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className="rounded-full object-cover shrink-0 border border-white/10"
      />
    );
  }

  return (
    <span
      aria-label={`${username} initials`}
      style={{
        width: size,
        height: size,
        background: `linear-gradient(135deg, ${color}, #0b1120)`,
        fontSize: Math.max(11, Math.round(size * 0.36)),
      }}
      className="inline-flex items-center justify-center rounded-full font-display font-semibold text-white shrink-0 border border-white/15 select-none"
    >
      {initials || 'TR'}
    </span>
  );
}
