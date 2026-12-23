import { Swatch } from "@client/ui/select";
import type { PrinterView } from "@shared/api";
import { mm, type NozzleChoice } from "@shared/nozzles";

/*
 * A printer's nozzles or toolheads seen from above, hanging off the gantry
 * in the order they sit on the machine: an H2's left nozzle on the left (it
 * is index 1), a U1's T1–T4 left to right. Each is a radio: its live size and
 * what feeds it; greyed, with the reason, when this plate cannot use it.
 * Used in the plate builder and in the send popup.
 */

export type Head = {
  index: number;
  label: string;
  diameter: number | null;
  /** Colours of what feeds it, in order: its toolhead's filament, or the AMS trays on that nozzle. */
  colours: Array<string | null>;
  /** Why it cannot print this plate; null when it can. */
  blocked: string | null;
  /** The block is its size (its size is struck through). */
  wrongSize: boolean;
  /** A toolhead's filament in words ("PLA"), under its swatch. */
  caption: string | null;
};

/** Heads from the printer's choices, in the order they sit on the machine. */
export function headsOf(printer: Pick<PrinterView, "link">, choices: readonly NozzleChoice[], blockedOf: (choice: NozzleChoice) => string | null): Head[] {
  const heads = choices.map((c): Head => {
    const blocked = blockedOf(c);
    const loaded = c.sources.filter((s) => s.loaded);
    return {
      index: c.index,
      label: c.label,
      diameter: c.diameter,
      colours: loaded.map((s) => s.colour),
      blocked,
      wrongSize: Boolean(blocked && /nozzle; this plate is for/.test(blocked)),
      // A toolhead holds one filament: say which. A Bambu nozzle's spools are listed below it.
      caption: printer.link === "bambu" ? null : (loaded[0]?.type ?? null),
    };
  });
  // H2: 0 is the right nozzle, so it is drawn second.
  return printer.link === "bambu" ? heads.sort((a, b) => b.index - a.index) : heads;
}

/** "Left", "T2": short enough for a small head. */
const shortName = (label: string) => label.replace(/ nozzle$/i, "");

export function NozzleHeads({
  heads,
  value,
  onChange,
  legend,
  name,
  compact,
  quiet,
}: {
  heads: Head[];
  /** Reasons not to list under the heads, because they are said elsewhere (the left-only strip's note). */
  quiet?: (reason: string) => boolean;
  value: number | null;
  onChange: (index: number) => void;
  legend: string;
  /** The radio group's name, unique on the page. */
  name: string;
  /** The builder's narrow panel: smaller heads. */
  compact?: boolean;
}) {
  const reasons = heads.filter((h) => h.blocked && !quiet?.(h.blocked));
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="mb-2 text-[0.86rem] font-semibold">{legend}</legend>
      {/* The gantry the heads hang from. */}
      <div className="relative">
        <div aria-hidden className="absolute inset-x-1 top-[7px] h-[5px] rounded-full bg-well shadow-[0_0_0_1.5px_var(--color-ink)]" />
        <div className={`relative grid gap-2 pt-[3px] ${compact ? "gap-1.5" : "sm:gap-3"}`} style={{ gridTemplateColumns: `repeat(${heads.length}, minmax(0, 1fr))` }} role="radiogroup" aria-label={legend}>
          {heads.map((head) => (
            <HeadCard key={head.index} head={head} on={value === head.index} name={name} compact={compact} onPick={() => onChange(head.index)} />
          ))}
        </div>
      </div>
      {reasons.length > 0 && (
        <ul className="m-0 mt-2.5 flex list-none flex-col gap-1 p-0">
          {reasons.map((h) => (
            <li key={h.index} className="flex gap-1.5 text-[0.8rem] leading-snug text-quiet">
              <span className="flex-none font-semibold text-text">{shortName(h.label)}:</span>
              <span>{h.blocked}</span>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}

function HeadCard({ head, on, name, compact, onPick }: { head: Head; on: boolean; name: string; compact?: boolean; onPick: () => void }) {
  const off = Boolean(head.blocked);
  const shown = head.colours.slice(0, compact ? 2 : 4);
  const more = head.colours.length - shown.length;
  return (
    <label className={`group relative flex min-w-0 flex-col items-center ${off ? "cursor-not-allowed" : "cursor-pointer"}`} title={head.blocked ?? undefined}>
      <input type="radio" name={name} className="peer sr-only" checked={on} disabled={off} onChange={onPick} />
      {/* The carriage clamp on the gantry. */}
      <span aria-hidden className={`h-3 w-5 rounded-b-[4px] border-x-[1.5px] border-b-[1.5px] border-ink ${on ? "bg-link" : off ? "bg-(--ui-off)" : "bg-card"}`} />
      <span
        className={`px flex w-full min-w-0 flex-col items-center gap-1 text-center transition-transform peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-link ${compact ? "px-1.5 py-2" : "px-2 py-2.5"} ${
          on
            ? "bg-link-wash [--px-b:2.5px] [--px-c:var(--color-link)] [--px-d:3px] [--px-dc:var(--color-link)] [--px-r:8px]"
            : off
              ? "bg-(--ui-off) [--px-c:var(--ui-off-edge)] [--px-r:8px]"
              : "bg-card [--px-c:var(--color-ink)] [--px-d:2px] [--px-dc:var(--color-ink)] [--px-r:8px] group-hover:-translate-y-px group-hover:[--px-d:3px]"
        }`}
      >
        <span className={`max-w-full truncate font-semibold leading-tight ${compact ? "text-[0.8rem]" : "text-[0.9rem]"} ${off ? "text-faint" : ""}`}>{shortName(head.label)}</span>
        <span className={`font-mono leading-none ${compact ? "text-[0.72rem]" : "text-[0.8rem]"} ${on ? "font-semibold text-link" : head.wrongSize ? "text-faint line-through decoration-1" : off ? "text-faint" : "text-quiet"}`}>
          {head.diameter != null ? mm(head.diameter) : "size ?"}
        </span>
        <span className={`flex min-h-4 items-center gap-1 ${off ? "opacity-50" : ""}`}>
          {shown.length ? shown.map((c, i) => <Swatch key={i} hex={c} size={compact ? 11 : 13} />) : <span className="text-[0.72rem] text-faint">empty</span>}
          {more > 0 && <span className="text-[0.7rem] font-semibold text-quiet">+{more}</span>}
          {head.caption && <span className={`truncate text-[0.74rem] font-medium ${off ? "text-faint" : "text-quiet"}`}>{head.caption}</span>}
        </span>
      </span>
      {/* The nozzle tip, pointing down at the bed. */}
      <svg aria-hidden viewBox="0 0 20 10" className="-mt-px h-2.5 w-5">
        <path d="M2 0 L18 0 L11.5 9 Q10 10.5 8.5 9 Z" className={on ? "fill-link" : off ? "fill-(--ui-off)" : "fill-card"} stroke="var(--color-ink)" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
      <span className="sr-only">{head.blocked ? `, can't be used: ${head.blocked}` : ""}</span>
    </label>
  );
}
