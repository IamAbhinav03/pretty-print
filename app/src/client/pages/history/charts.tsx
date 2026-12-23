/*
 * The four little charts above the History table, drawn in the app's marker
 * look: ink-edged bars on paper, status colours as everywhere else (printing
 * orange, paused violet, printed mint, failed red, cancelled grey), one blue
 * for plain amounts. No chart library: plain elements, so they reflow with
 * the card. Every bar and cell answers hover (and bars focus) with a tooltip;
 * the numbers it shows are also printed beside the bars or kept in a hidden table.
 */
import { useRef, useState, type FocusEvent, type PointerEvent, type ReactNode } from "react";

import type { HistoryStats, RunStatus } from "@shared/history";
import { formatGrams } from "@shared/format";
import { Card } from "@client/ui/surface";

import { RUN_LABEL } from "./words";

/** Bottom to top in a stacked bar. This order keeps neighbours apart for colour-blind eyes too (checked with the dataviz palette validator). */
export const STACK: RunStatus[] = ["printed", "cancelled", "failed", "paused", "printing"];

/** Status fills, as on the table's badges and progress bars: printing and paused carry the marker hatching. */
export const STATUS_FILL: Record<RunStatus, string> = {
  printed: "bg-done",
  cancelled: "bg-faint",
  failed: "bg-fail",
  paused: "bg-plan hatch",
  printing: "bg-run hatch",
};

/** A plain amount (grams, prints, hours): one blue, the same in every chart. */
const AMOUNT = "bg-marker-sky";
/** The thin ink edge every bar wears. */
const INK = "shadow-[0_0_0_1.5px_var(--color-ink)]";
/** The highlighter wash behind the row or column under the pointer. */
const HOVER = "outline-none hover:bg-(--ui-swipe-soft) focus-visible:bg-(--ui-swipe-soft)";

/* ---------- tooltip ---------- */

type Tip = { x: number; y: number; body: ReactNode } | null;

/** A chrome-coloured note over the mark under the pointer or the keyboard, inside its card. */
function useTip() {
  const box = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<Tip>(null);
  const show = (e: PointerEvent<HTMLElement> | FocusEvent<HTMLElement>, body: ReactNode) => {
    const outer = box.current?.getBoundingClientRect();
    const mark = e.currentTarget.getBoundingClientRect();
    if (!outer) return;
    setTip({ x: mark.left + mark.width / 2 - outer.left, y: mark.top - outer.top, body });
  };
  const hide = () => setTip(null);
  const view = tip && (
    <div
      role="tooltip"
      className="pointer-events-none absolute z-20 w-max max-w-[16rem] -translate-x-1/2 -translate-y-[calc(100%+8px)] rounded-[9px_4px_8px_5px/5px_8px_4px_9px] bg-night px-2.5 py-1.5 text-[0.8rem] leading-snug text-on-night shadow-[0_0_0_1.5px_var(--color-ink),3px_3px_0_1.5px_var(--color-flame)]"
      style={{ left: Math.max(70, Math.min(tip.x, (box.current?.clientWidth ?? 0) - 70)), top: tip.y }}
    >
      {tip.body}
    </div>
  );
  /** Hover and focus handlers for a mark. */
  const on = (body: ReactNode) => ({
    onPointerEnter: (e: PointerEvent<HTMLElement>) => show(e, body),
    onPointerLeave: hide,
    onFocus: (e: FocusEvent<HTMLElement>) => show(e, body),
    onBlur: hide,
  });
  return { box, view, on };
}

/** A row in a tooltip: the value strong, then what it is, keyed by a short stroke of its colour. */
function TipRow({ fill, value, label }: { fill?: string; value: ReactNode; label: string }) {
  return (
    <div className="flex items-center gap-2">
      {fill && <span aria-hidden className={`h-[3px] w-3 flex-none rounded-full ${fill}`} />}
      <span className="tnum font-bold">{value}</span>
      <span className="opacity-80">{label}</span>
    </div>
  );
}

/** One chart's card: a title, a line of what it shows, the chart. */
export function ChartCard({ title, lead, children, className = "", aside }: { title: string; lead?: ReactNode; children: ReactNode; className?: string; aside?: ReactNode }) {
  return (
    <Card as="section" className={`relative flex min-w-0 flex-col gap-3 p-4 ${className}`}>
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <div className="min-w-0">
          <h3 className="text-[0.95rem] font-bold text-text">{title}</h3>
          {lead && <p className="text-[0.8rem] text-quiet">{lead}</p>}
        </div>
        {aside}
      </header>
      {children}
    </Card>
  );
}

/* ---------- words ---------- */

const dayFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const dayLongFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
/** "23 Dec" from "2026-12-23" (a calendar day, so no zone shifts it). */
export const dayLabel = (day: string) => dayFmt.format(new Date(`${day}T00:00:00Z`));
const dayLong = (day: string) => dayLongFmt.format(new Date(`${day}T00:00:00Z`));

/** Hours: one decimal under ten, whole after. */
export const hoursText = (h: number) => `${h < 10 ? Math.round(h * 10) / 10 : Math.round(h)} h`;
export const percentText = (rate: number | null) => (rate == null ? "—" : `${Math.round(rate * 100)}%`);
const prints = (n: number) => (n === 1 ? "1 print" : `${n} prints`);

/** A tidy top for an axis that counts prints: 2, 4, 6, 8 or 10 times a power of ten, so its half is whole too. */
export function niceMax(max: number) {
  if (max <= 2) return 2;
  const p = 10 ** Math.floor(Math.log10(max));
  const m = max / p;
  return (m <= 2 ? 2 : m <= 4 ? 4 : m <= 6 ? 6 : m <= 8 ? 8 : 10) * p;
}

/* ---------- prints over time ---------- */

export function StatusKey({ statuses }: { statuses: RunStatus[] }) {
  return (
    <ul className="m-0 flex list-none flex-wrap gap-x-3 gap-y-1 p-0 text-[0.76rem] text-quiet">
      {statuses.map((s) => (
        <li key={s} className="inline-flex items-center gap-1.5">
          <span aria-hidden className={`size-[10px] rounded-[3px] ${INK} ${STATUS_FILL[s]}`} />
          {RUN_LABEL[s]}
        </li>
      ))}
    </ul>
  );
}

/** Prints started per day (or week), stacked by how they ended. */
export function TimelineChart({ timeline }: { timeline: HistoryStats["timeline"] }) {
  const { box, view, on } = useTip();
  const { buckets, size } = timeline;
  const totals = buckets.map((b) => STACK.reduce((a, s) => a + b.counts[s], 0));
  const top = niceMax(Math.max(...totals, 1));
  const used = STACK.filter((s) => buckets.some((b) => b.counts[s] > 0));
  const label = (start: string) => (size === "week" ? `Week of ${dayLong(start)}` : dayLong(start));
  // A few dates under the axis: the ends and the middle.
  const ticks = buckets.length <= 1 ? [0] : buckets.length <= 4 ? buckets.map((_, i) => i) : [0, Math.floor((buckets.length - 1) / 2), buckets.length - 1];
  const tickAt = (i: number) =>
    buckets.length > 1 && i === 0 ? { left: 0 } : buckets.length > 1 && i === buckets.length - 1 ? { right: 0 } : { left: `${((i + 0.5) / buckets.length) * 100}%`, transform: "translateX(-50%)" };

  return (
    <ChartCard title="Prints over time" lead={`Prints started each ${size}, by how they ended`} className="lg:col-span-2" aside={<StatusKey statuses={used.length ? used : ["printed"]} />}>
      <div ref={box} className="relative">
        <div className="flex gap-2">
          {/* Y axis: 0, half, top. */}
          <div aria-hidden className="tnum flex h-[128px] flex-col justify-between text-right text-[0.7rem] leading-none text-faint">
            <span>{top}</span>
            <span>{top / 2}</span>
            <span>0</span>
          </div>
          <div className="relative min-w-0 flex-1">
            <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[128px]">
              <div className="absolute inset-x-0 top-0 border-t border-rule-2" />
              <div className="absolute inset-x-0 top-1/2 border-t border-rule-2" />
              <div className="absolute inset-x-0 bottom-0 border-t border-rule" />
            </div>
            <div className="relative flex h-[128px] items-end">
              {buckets.map((b, i) => {
                const n = totals[i]!;
                const body = (
                  <>
                    <div className="mb-1 font-semibold">{label(b.start)}</div>
                    {n === 0 ? (
                      <div className="opacity-80">No prints</div>
                    ) : (
                      [...STACK].reverse().map((s) => b.counts[s] > 0 && <TipRow key={s} fill={STATUS_FILL[s]} value={b.counts[s]} label={RUN_LABEL[s].toLowerCase()} />)
                    )}
                  </>
                );
                return (
                  <div
                    key={b.start}
                    tabIndex={n ? 0 : -1}
                    aria-label={`${label(b.start)}: ${prints(n)}`}
                    className={`flex h-full min-w-0 flex-1 cursor-default items-end justify-center rounded-[3px] px-[1px] ${HOVER}`}
                    {...on(body)}
                  >
                    {n > 0 && (
                      <div className={`flex w-full max-w-[24px] flex-col-reverse gap-[2px] overflow-hidden rounded-t-[4px] rounded-b-[1px] bg-card ${INK}`} style={{ height: `${(n / top) * 100}%` }}>
                        {STACK.map((s) => b.counts[s] > 0 && <div key={s} className={`min-h-[2px] ${STATUS_FILL[s]}`} style={{ flexGrow: b.counts[s], flexBasis: 0 }} />)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <div aria-hidden className="relative mt-1.5 h-4 text-[0.72rem] text-faint">
              {ticks.map((i) => (
                <span key={i} className="tnum absolute whitespace-nowrap" style={tickAt(i)}>
                  {dayLabel(buckets[i]!.start)}
                </span>
              ))}
            </div>
          </div>
        </div>
        {view}
        <table className="sr-only">
          <caption>Prints started each {size}, by status</caption>
          <thead>
            <tr>
              <th>{size === "week" ? "Week of" : "Day"}</th>
              {STACK.map((s) => (
                <th key={s}>{RUN_LABEL[s]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {buckets.map((b, i) =>
              totals[i] ? (
                <tr key={b.start}>
                  <th>{b.start}</th>
                  {STACK.map((s) => (
                    <td key={s}>{b.counts[s]}</td>
                  ))}
                </tr>
              ) : null,
            )}
          </tbody>
        </table>
      </div>
    </ChartCard>
  );
}

/* ---------- horizontal bars ---------- */

/** A bar along a track, ink-edged, from the left. */
function Bar({ share, className = AMOUNT }: { share: number; className?: string }) {
  return (
    <span className="relative block h-[12px] min-w-0 flex-1">
      {share > 0 && <span className={`absolute inset-y-0 left-0 rounded-l-[1px] rounded-r-[4px] ${INK} ${className}`} style={{ width: `max(3px, ${Math.min(1, share) * 100}%)` }} />}
    </span>
  );
}

/** Grams of filament per material, printed runs only. */
export function MaterialsChart({ materials }: { materials: HistoryStats["materials"] }) {
  const { box, view, on } = useTip();
  const shown = materials.slice(0, 6);
  const rest = materials.slice(6);
  const rows = rest.length ? [...shown, { type: `${rest.length} more`, grams: rest.reduce((a, m) => a + m.grams, 0), estimated: rest.some((m) => m.estimated) }] : shown;
  const max = Math.max(...rows.map((m) => m.grams), 1);
  const total = materials.reduce((a, m) => a + m.grams, 0);
  return (
    <ChartCard title="Filament by material" lead="On prints that finished">
      {rows.length === 0 ? (
        <p className="text-[0.86rem] text-quiet">No grams known yet.</p>
      ) : (
        <div ref={box} className="relative">
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
            {rows.map((m) => (
              <li
                key={m.type}
                tabIndex={0}
                className={`grid cursor-default grid-cols-[5.5rem_1fr_auto] items-center gap-2.5 rounded-[3px] ${HOVER}`}
                {...on(
                  <>
                    <div className="mb-0.5 font-semibold">{m.type}</div>
                    <TipRow value={formatGrams(m.grams)} label={`· ${Math.round((m.grams / total) * 100)}% of all`} />
                    {m.estimated && <div className="opacity-80">Partly the slicer's estimate</div>}
                  </>,
                )}
              >
                <span className="truncate text-[0.84rem] font-semibold text-text" title={m.type}>
                  {m.type}
                </span>
                <Bar share={m.grams / max} />
                <span className="tnum text-right text-[0.82rem] text-quiet">
                  {m.estimated ? "≈ " : ""}
                  {formatGrams(m.grams)}
                </span>
              </li>
            ))}
          </ul>
          {view}
        </div>
      )}
      {materials.some((m) => m.estimated) && <p className="mt-auto text-[0.74rem] text-faint">≈ some of it is the slicer's estimate, not what was used.</p>}
    </ChartCard>
  );
}

const PRINTER_COLS = "grid-cols-[minmax(4.5rem,7rem)_1fr_1fr_2.75rem]";

/** Prints and hours per printer, each on its own scale, with how many printed fine. */
export function PrintersChart({ printers }: { printers: HistoryStats["printers"] }) {
  const { box, view, on } = useTip();
  const maxPrints = Math.max(...printers.map((p) => p.prints), 1);
  const maxHours = Math.max(...printers.map((p) => p.hours), 0.1);
  return (
    <ChartCard title="Per printer" lead="Prints and hours each, and the share that printed fine">
      <div ref={box} className="relative">
        <div aria-hidden className={`mb-1.5 grid ${PRINTER_COLS} gap-3 text-[0.72rem] font-semibold uppercase tracking-[0.06em] text-faint`}>
          <span />
          <span>Prints</span>
          <span>Hours</span>
          <span className="text-right">OK</span>
        </div>
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {printers.map((p) => (
            <li
              key={p.code}
              tabIndex={0}
              className={`grid cursor-default ${PRINTER_COLS} items-center gap-3 rounded-[3px] ${HOVER}`}
              {...on(
                <>
                  <div className="mb-0.5 font-semibold">{p.name}</div>
                  <TipRow value={p.prints} label={p.prints === 1 ? "print" : "prints"} />
                  <TipRow value={hoursText(p.hours)} label="printing" />
                  <TipRow value={percentText(p.successRate)} label="printed fine, of those that ended" />
                </>,
              )}
            >
              <span className="truncate text-[0.84rem] font-semibold text-text" title={p.name}>
                {p.name}
              </span>
              <span className="flex min-w-0 items-center gap-2">
                <Bar share={p.prints / maxPrints} />
                <span className="tnum w-7 text-right text-[0.82rem] text-quiet">{p.prints}</span>
              </span>
              <span className="flex min-w-0 items-center gap-2">
                <Bar share={p.hours / maxHours} />
                <span className="tnum w-10 text-right text-[0.82rem] text-quiet">{hoursText(p.hours)}</span>
              </span>
              <span className="tnum text-right text-[0.82rem] font-semibold text-text">{percentText(p.successRate)}</span>
            </li>
          ))}
        </ul>
        {view}
      </div>
    </ChartCard>
  );
}

/* ---------- when people print ---------- */

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DAYS_LONG = ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"];
/** Five steps of one blue, paler to deeper (mixed with the card, so every theme gets its own). */
const STEPS = [22, 40, 58, 78, 100];
const stepOf = (n: number, max: number) => (n <= 0 ? -1 : Math.min(STEPS.length - 1, Math.ceil((n / max) * STEPS.length) - 1));
const cellFill = (step: number) => (step < 0 ? "var(--color-rule-2)" : `color-mix(in oklab, var(--color-marker-blue) ${STEPS[step]}%, var(--color-card))`);
const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;

/** Starts by weekday and hour, in the makerspace's time. */
export function HeatmapChart({ heatmap, zone }: { heatmap: number[][]; zone: string }) {
  const { box, view, on } = useTip();
  const max = Math.max(...heatmap.flat(), 1);
  // The busiest slot, said in words under the chart and to screen readers.
  let best = { d: 0, h: 0, n: 0 };
  heatmap.forEach((row, d) => row.forEach((n, h) => n > best.n && (best = { d, h, n })));
  const where = zone === "Asia/Kolkata" ? "India time" : zone;
  return (
    <ChartCard title="When people print" lead={`Prints started, by weekday and hour (${where})`} className="lg:col-span-2">
      <div ref={box} className="relative">
        <div className="overflow-x-auto">
          <div className="min-w-[30rem]" role="img" aria-label={best.n ? `Busiest: ${DAYS_LONG[best.d]} at ${hh(best.h)}, ${prints(best.n)}` : "No prints"}>
            <div className="grid grid-cols-[2.25rem_repeat(24,minmax(0,1fr))] gap-[3px]">
              {heatmap.map((row, d) => (
                <div key={d} className="contents">
                  <span className="self-center text-[0.72rem] text-faint">{DAYS[d]}</span>
                  {row.map((n, h) => (
                    <span
                      key={h}
                      className={`h-[14px] rounded-[3px] ${n ? "shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-ink)_35%,transparent)]" : ""} hover:shadow-[0_0_0_2px_var(--color-ink)]`}
                      style={{ background: cellFill(stepOf(n, max)) }}
                      {...on(
                        <>
                          <div className="mb-0.5 font-semibold">
                            {DAYS_LONG[d]}, {hh(h)}–{hh((h + 1) % 24)}
                          </div>
                          <TipRow value={n} label={n === 1 ? "print started" : "prints started"} />
                        </>,
                      )}
                    />
                  ))}
                </div>
              ))}
              <span />
              {Array.from({ length: 24 }, (_, h) => (
                <span key={h} className="tnum text-center text-[0.68rem] text-faint">
                  {h % 6 === 0 ? hh(h).slice(0, 2) : ""}
                </span>
              ))}
            </div>
          </div>
        </div>
        {view}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[0.76rem] text-quiet">
        <span>{best.n > 0 && `Busiest: ${DAYS_LONG[best.d]} around ${hh(best.h)}`}</span>
        <span className="inline-flex items-center gap-1.5" aria-hidden>
          Fewer
          {[-1, 0, 1, 2, 3, 4].map((s) => (
            <span key={s} className="size-[10px] rounded-[2px]" style={{ background: cellFill(s) }} />
          ))}
          More
        </span>
      </div>
    </ChartCard>
  );
}
