import { Sheet } from "@client/components/sheet";

/** How far along a print is: a box being coloured in. */
export function Progress({ percent, label, paused }: { percent: number; label: string; paused?: boolean }) {
  const value = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <Sheet role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} radius={6} className="h-[18px]">
      <div className="h-full overflow-hidden rounded-[5px]">
        <div className="h-full border-r-2 border-solid border-ink" style={{ width: `${value}%`, background: paused ? "var(--color-violet)" : "var(--color-orange)", transition: "width 500ms ease-out" }} />
      </div>
    </Sheet>
  );
}
