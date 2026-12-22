/*
 * Progress as pixel blocks. Each block is one copy when there are few;
 * past `max` blocks they stand for a share of the whole. Blocks fill left
 * to right: printed (green), printing (amber, marching), on a plate
 * (violet), waiting (empty).
 */

export type Counts = { printed: number; printing: number; planned: number; waiting: number };

const total = (c: Counts) => c.printed + c.printing + c.planned + c.waiting;

const KIND = {
  printed: "bg-done",
  printing: "bg-run bg-[repeating-linear-gradient(90deg,transparent_0_2px,rgb(255_255_255/0.35)_2px_4px)] bg-[length:8px_100%] motion-safe:animate-[px-march_600ms_steps(4,end)_infinite]",
  planned: "bg-plan/70",
  waiting: "bg-[#e3e1ec]",
} as const;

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
  const h = size === "s" ? "h-[6px]" : "h-[8px]";
  return (
    <span className={`flex items-stretch gap-[2px] ${className}`} role="img" aria-label={describe(counts)}>
      {kinds.map((k, i) => (
        <span key={i} className={`${h} min-w-[3px] flex-1 ${KIND[k]}`} style={{ maxWidth: n <= 12 ? 18 : undefined }} />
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

/** "3 of 5 printed" with blocks under it. */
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

/** A plain percentage bar for one plate on a printer. */
export function PercentBar({ percent, className = "" }: { percent: number; className?: string }) {
  const filled = Math.round(Math.max(0, Math.min(100, percent)) / 5);
  return (
    <span className={`flex gap-[2px] ${className}`} role="progressbar" aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100}>
      {Array.from({ length: 20 }, (_, i) => (
        <span key={i} className={`h-[8px] flex-1 ${i < filled ? (i === filled - 1 ? "bg-run motion-safe:animate-[px-blink_1.2s_steps(2,end)_infinite]" : "bg-run") : "bg-[#e3e1ec]"}`} />
      ))}
    </span>
  );
}

/** Legend for the block colours. */
export function BlocksKey({ className = "" }: { className?: string }) {
  const item = (cls: string, word: string) => (
    <span className="inline-flex items-center gap-1.5">
      <span className={`size-[8px] ${cls}`} />
      {word}
    </span>
  );
  return (
    <span className={`flex flex-wrap gap-x-4 gap-y-1 text-[0.8rem] text-quiet ${className}`}>
      {item("bg-done", "Printed")}
      {item("bg-run", "Printing")}
      {item("bg-plan/70", "On a plate")}
      {item("bg-[#e3e1ec]", "Waiting")}
    </span>
  );
}
