/*
 * Progress drawn in marker. Each copy is a little outlined square when
 * there are few; past `max` squares they stand for a share of the whole.
 * Squares fill left to right: printed (mint), printing (orange, with
 * hatching that crawls), on a plate (violet), waiting (empty).
 */

export type Counts = { printed: number; printing: number; planned: number; waiting: number };

const total = (c: Counts) => c.printed + c.printing + c.planned + c.waiting;

const KIND = {
  printed: "bg-done",
  printing: "bg-run hatch crawl",
  planned: "bg-plan",
  waiting: "bg-card",
} as const;

/** One marker square's edge: thin ink, uneven corners. */
const SQUARE = "px [--px-c:var(--color-ink)]";
const EDGE = "[--px-b:1.5px] [--px-r:2.5px]";
const THIN_EDGE = "[--px-b:1px] [--px-r:1.5px]";

export function CopyBlocks({ counts, max = 24, size = "m", className = "" }: { counts: Counts; max?: number; size?: "s" | "m"; className?: string }) {
  const n = total(counts);
  if (n === 0) return null;
  const blocks = Math.min(n, max);
  const per = n / blocks;
  // Which kind each block shows, in order.
  const kinds: Array<keyof typeof KIND> = [];
  const edges = [counts.printed, counts.printed + counts.printing, counts.printed + counts.printing + counts.planned];
  for (let i = 0; i < blocks; i += 1) {
    const at = (i + 0.5) * per;
    kinds.push(at < edges[0]! ? "printed" : at < edges[1]! ? "printing" : at < edges[2]! ? "planned" : "waiting");
  }
  const h = size === "s" ? "h-[8px]" : "h-[11px]";
  // Many squares sit closer, so a long run still fits a narrow cell.
  const dense = blocks > 12;
  return (
    <span className={`flex min-w-0 items-center px-[2px] py-[2px] ${dense ? "gap-[2.5px]" : "gap-[4px]"} ${className}`} role="img" aria-label={describe(counts)}>
      {kinds.map((k, i) => (
        <span key={i} className={`${SQUARE} ${h} flex-1 ${dense ? `min-w-[3px] ${THIN_EDGE}` : `min-w-[4px] ${EDGE}`} ${KIND[k]}`} style={{ maxWidth: n <= 12 ? 18 : undefined }} />
      ))}
    </span>
  );
}

export function describe(c: Counts) {
  const parts = [
    c.printed && `${c.printed} printed`,
    c.printing && `${c.printing} printing`,
    c.planned && `${c.planned} on a plate`,
    c.waiting && `${c.waiting} waiting`,
  ].filter(Boolean);
  return `${parts.join(", ")} of ${total(c)}`;
}

/** "3 of 5 printed" with squares under it. */
export function PrintProgress({ counts, className = "" }: { counts: Counts; className?: string }) {
  const n = total(counts);
  return (
    <span className={`flex min-w-[8rem] flex-col gap-1.5 ${className}`}>
      <span className="tnum text-[0.8rem] font-semibold text-quiet">
        <span className="text-text">{counts.printed}</span> of {n} printed
      </span>
      <CopyBlocks counts={counts} size="s" />
    </span>
  );
}

/** A marker bar for one plate on a printer: an inked tube filling with hatched orange. Paused: violet, like a paused printer, and still. */
export function PercentBar({ percent, tone = "run", className = "" }: { percent: number; tone?: "run" | "done" | "stopped" | "paused"; className?: string }) {
  const p = Math.max(0, Math.min(100, percent));
  return (
    <span
      className={`px relative block h-[14px] overflow-hidden bg-card [--px-c:var(--color-ink)] [--px-r:7px] ${className}`}
      role="progressbar"
      aria-valuenow={Math.round(percent)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <span
        className={`absolute inset-y-0 left-0 rounded-[7px_3px_6px_4px/4px_6px_3px_7px] border-r-2 border-ink transition-[width] duration-500 ease-out ${tone === "run" ? "hatch crawl bg-run" : tone === "done" ? "bg-done" : tone === "paused" ? "hatch bg-plan" : "hatch bg-faint"}`}
        style={{ width: `${p}%`, borderRightWidth: p > 0 && p < 100 ? 2 : 0 }}
      />
    </span>
  );
}

/** Legend for the square colours. `plates`: false where plates are never mentioned (members' own prints). */
export function BlocksKey({ className = "", plates = true }: { className?: string; plates?: boolean }) {
  const item = (cls: string, word: string) => (
    <span className="inline-flex items-center gap-1.5">
      <span className={`${SQUARE} ${EDGE} size-[10px] ${cls}`} />
      {word}
    </span>
  );
  return (
    <span className={`flex flex-wrap gap-x-4 gap-y-1 text-[0.8rem] text-quiet ${className}`}>
      {item("bg-done", "Printed")}
      {item("bg-run hatch", "Printing")}
      {plates && item("bg-plan", "On a plate")}
      {item("bg-card", "Waiting")}
    </span>
  );
}
