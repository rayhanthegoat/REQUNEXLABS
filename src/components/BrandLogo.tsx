export function BrandLogo({
  compact = false,
  size = 28,
}: {
  compact?: boolean;
  size?: number;
}) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0">
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="rqnPrism" x1="4" y1="3" x2="32" y2="33" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="50%" stopColor="#2F6BFF" />
            <stop offset="100%" stopColor="#7C4DFF" />
          </linearGradient>
        </defs>
        <path
          d="M18 2L32 10V26L18 34L4 26V10L18 2Z"
          fill="#0B1120"
          stroke="url(#rqnPrism)"
          strokeWidth="2"
        />
        <path
          d="M10.5 23L15.5 16.5L19.5 20L25.5 12"
          stroke="#38BDF8"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M21.5 12H25.5V16"
          stroke="#A78BFA"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {!compact && (
        <span className="font-display text-lg font-semibold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
          REQUNEX
        </span>
      )}
    </span>
  );
}
