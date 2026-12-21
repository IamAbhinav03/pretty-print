import type { ReactNode } from "react";

export type StatTone = "cream" | "aqua" | "sun" | "mint" | "chrome" | "porcelain";

const FILL: Record<StatTone, string> = {
  cream: "bg-cream-2",
  aqua: "bg-aqua-wash",
  sun: "bg-sun-wash",
  mint: "bg-mint-wash",
  chrome: "bg-chrome",
  porcelain: "bg-porcelain",
};

/** One number that matters, set large, with what it counts under it. */
export function Stat({
  label,
  value,
  hint,
  tone = "porcelain",
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  tone?: StatTone;
}) {
  return (
    <div className={`rounded-panel border-[3px] border-ink p-[18px] shadow-stamp ${FILL[tone]}`}>
      <div className="font-display text-[36px] leading-none text-ink tabular-nums">{value}</div>
      <div className="mt-[8px] font-mono text-[12px] font-bold uppercase tracking-[0.08em] text-ink-2">{label}</div>
      {hint && <div className="mt-[4px] text-[13.5px] leading-[1.4] text-ink-3">{hint}</div>}
    </div>
  );
}
