/**
 * The sign: a nozzle laying a bead, on a lit disc, beside a script wordmark.
 * The script face is for this mark only — everything else uses the slab.
 */
export function Brand({ size = 34, lit = false, onDark = true }: { size?: number; lit?: boolean; onDark?: boolean }) {
  return (
    <span className="flex items-center gap-[11px]">
      <svg
        aria-hidden
        width={size}
        height={size}
        viewBox="0 0 34 34"
        className="flex-none"
      >
        <circle cx="17" cy="17" r="15" fill="var(--color-sun)" stroke="var(--color-ink)" strokeWidth="3" />
        {/* the heater block */}
        <rect x="10.5" y="7" width="13" height="7.5" rx="1.5" fill="var(--color-ink)" />
        {/* the nozzle cone */}
        <path d="M13 14.5h8l-2.6 5.2h-2.8z" fill="var(--color-ink)" />
        {/* the bead it lays */}
        <rect x="7.5" y="22.5" width="19" height="3.6" rx="1.8" fill="var(--color-cherry-dk)" />
      </svg>
      <span
        className={`font-script leading-none ${onDark ? "text-cream" : "text-cherry-dk"} ${lit ? "ppp-neon" : ""}`}
        style={{ fontSize: Math.round(size * 0.66) }}
      >
        Pretty Print
      </span>
    </span>
  );
}
