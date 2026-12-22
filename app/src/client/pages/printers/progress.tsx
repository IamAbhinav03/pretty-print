import { Sketch } from "@client/components/sketch";

/** How far along a print is: a box being coloured in. */
export function Progress({ percent, label, paused }: { percent: number; label: string; paused?: boolean }) {
  const value = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <Sketch role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} seed={label} radius={7} shadow={3} cap={paused ? "var(--color-violet)" : "var(--color-orange)"} className="h-[30px]">
      <span data-cap className="block h-full" style={{ width: `${value}%`, transition: "width 500ms ease-out" }} />
    </Sketch>
  );
}
