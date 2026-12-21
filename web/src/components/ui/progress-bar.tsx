/** How far along something is. `value` is 0–1. The percentage is also written. */
export function ProgressBar({
  value,
  label,
  showValue = true,
  className = "",
}: {
  value: number;
  label?: string;
  showValue?: boolean;
  className?: string;
}) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div className={className}>
      {(label || showValue) && (
        <div className="mb-[6px] flex items-baseline justify-between gap-[10px] font-mono text-[12px] font-bold uppercase tracking-[0.08em] text-ink-2">
          <span>{label}</span>
          {showValue && <span className="tabular-nums">{pct}%</span>}
        </div>
      )}
      <div
        role="progressbar"
        aria-label={label ?? "Progress"}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="h-[14px] overflow-hidden rounded-full border-[3px] border-ink bg-cream-2"
      >
        <div className="layers h-full bg-sun transition-[width] duration-200" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
