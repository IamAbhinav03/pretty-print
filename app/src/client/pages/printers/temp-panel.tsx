import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react";

import { useTempHistory } from "@client/lib/api";
import { Tag } from "@client/ui/badge";
import type { PrinterView } from "@shared/api";
import { mm } from "@shared/nozzles";
import type { PrinterState } from "@shared/printer-state";
import { TEMP_EVERY_MS, TEMP_KEEP_MS, readingsOf, sampleOf, type Reading, type TempSample } from "@shared/printer-temps";

/** Each heater's colour, the same in the table and the graph. */
const COLOUR: Record<string, string> = {
  nozzle: "var(--color-marker-orange)",
  right: "var(--color-marker-orange)",
  left: "var(--color-marker-pink)",
  t0: "var(--color-marker-orange)",
  t1: "var(--color-marker-pink)",
  t2: "var(--color-marker-violet)",
  t3: "var(--color-marker-sky)",
  bed: "var(--color-marker-blue)",
  chamber: "var(--color-marker-mint)",
};
export const colourOf = (key: string) => COLOUR[key] ?? "var(--color-quiet)";

const RANGES = [5, 15, 30] as const;
type Range = (typeof RANGES)[number];

/** Where a heater stands: heating up, at its target, cooling down or simply off. */
function stateOf(r: Reading): { words: string; tone: "run" | "done" | "wait" | "off" } {
  if (r.target !== null) return Math.abs(r.now - r.target) <= 2 ? { words: "At target", tone: "done" } : r.now < r.target ? { words: "Heating", tone: "run" } : { words: "Cooling", tone: "wait" };
  return r.now >= 45 ? { words: "Cooling", tone: "wait" } : { words: "Off", tone: "off" };
}
const TONE = { run: "text-run-deep", done: "text-done-deep", wait: "text-wait-deep", off: "text-faint" } as const;

/**
 * The printer's heaters as Fluidd shows them: a table (colour, name, state,
 * actual, target) over a graph of the last minutes, targets dashed. Click a
 * row to hide or show its lines; point at the graph to read any moment.
 */
export function TempPanel({ printer, live }: { printer: PrinterView; live: PrinterState }) {
  const readings = readingsOf(live, printer.model);
  const samples = useSamples(printer.code, live);
  const [range, setRange] = useState<Range>(15);
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const toggle = (key: string) =>
    setHidden((h) => {
      const next = new Set(h);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  if (readings.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      <div className="px overflow-hidden bg-card [--px-c:var(--color-rule)]">
        <table className="w-full border-collapse text-[0.88rem]">
          <thead>
            <tr className="text-left text-[0.72rem] font-semibold uppercase tracking-[0.06em] text-faint">
              <th className="py-2 pl-3 pr-2 font-semibold">Heater</th>
              <th className="px-2 py-2 font-semibold">State</th>
              <th className="px-2 py-2 text-right font-semibold">Actual</th>
              <th className="py-2 pl-2 pr-3 text-right font-semibold">Target</th>
            </tr>
          </thead>
          <tbody>
            {readings.map((r) => {
              const off = hidden.has(r.key);
              const state = stateOf(r);
              const share = r.target ? Math.min(1, r.now / r.target) : 0;
              return (
                <tr key={r.key} className={`border-t border-rule ${off ? "opacity-50" : ""}`}>
                  <td className="py-2 pl-3 pr-2">
                    <button
                      type="button"
                      onClick={() => toggle(r.key)}
                      aria-pressed={!off}
                      title={off ? `Show ${r.label} on the graph` : `Hide ${r.label} from the graph`}
                      className="flex cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-left font-semibold text-text"
                    >
                      <span aria-hidden className="h-3 w-3 flex-none rounded-[2px] border-2" style={{ borderColor: colourOf(r.key), background: off ? "transparent" : colourOf(r.key) }} />
                      {r.label}
                      {r.size != null && <span className="font-mono text-[0.76rem] font-normal text-faint">{mm(r.size)}</span>}
                      {r.inUse && <Tag className="!h-4 !px-1 !text-[0.66rem]">In use</Tag>}
                    </button>
                  </td>
                  <td className="px-2 py-2">
                    <div className={`text-[0.8rem] font-semibold ${TONE[state.tone]}`}>{state.words}</div>
                    {r.target !== null && (
                      <div aria-hidden className="mt-1 h-[4px] w-full max-w-[6rem] overflow-hidden rounded-full bg-well">
                        <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${share * 100}%`, background: colourOf(r.key) }} />
                      </div>
                    )}
                  </td>
                  <td className="tnum px-2 py-2 text-right font-mono text-[1.02rem] font-semibold">{r.now}°C</td>
                  <td className="tnum py-2 pl-2 pr-3 text-right font-mono text-quiet">{r.target !== null ? `${r.target}°C` : <span className="text-faint">off</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="px bg-card p-3 [--px-c:var(--color-rule)]">
        <div className="mb-2 flex items-center justify-between gap-3">
          <span className="text-[0.8rem] text-quiet">Last {range} minutes</span>
          <div role="group" aria-label="How far back" className="flex gap-1">
            {RANGES.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={range === m}
                onClick={() => setRange(m)}
                className={`cursor-pointer rounded-[3px] border-0 px-2 py-0.5 font-mono text-[0.76rem] ${range === m ? "bg-text text-card" : "bg-well text-quiet hover:text-text"}`}
              >
                {m}m
              </button>
            ))}
          </div>
        </div>
        <TempGraph samples={samples} series={readings.filter((r) => !hidden.has(r.key))} minutes={range} />
      </div>
    </div>
  );
}

/** The server's half hour, then a sample of the live readings every two seconds while the page is open. */
function useSamples(code: string, live: PrinterState): TempSample[] {
  const history = useTempHistory(code);
  const [mine, setMine] = useState<TempSample[]>([]);
  const latest = useRef(live);
  latest.current = live;
  useEffect(() => {
    const note = () => {
      const s = sampleOf(latest.current, Date.now());
      if (s) setMine((list) => [...list.filter((x) => x.t >= Date.now() - TEMP_KEEP_MS), s]);
    };
    note();
    const timer = setInterval(note, TEMP_EVERY_MS);
    return () => clearInterval(timer);
  }, [code]);
  return useMemo(() => {
    const server = history.data ?? [];
    const last = server.at(-1)?.t ?? 0;
    return [...server, ...mine.filter((s) => s.t > last)];
  }, [history.data, mine]);
}

const H = 190;
const GAP_MS = TEMP_EVERY_MS * 4;
/** A reading held longer than this is real (at its target), not a printer slow to report. */
const HOLD_MS = 8_000;
const PAD = { l: 34, r: 8, t: 8, b: 20 };

function TempGraph({ samples, series, minutes }: { samples: TempSample[]; series: Reading[]; minutes: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(560);
  const [hover, setHover] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => entry && setWidth(Math.max(240, Math.round(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const end = samples.at(-1)?.t ?? Date.now();
  const start = end - minutes * 60_000;
  const shown = samples.filter((s) => s.t >= start);
  const keys = series.map((s) => s.key);

  let top = 50;
  for (const s of shown) for (const k of keys) {
    const v = s.r[k];
    if (v) top = Math.max(top, v[0], v[1] ?? 0);
  }
  const step = top > 200 ? 50 : 25;
  top = Math.ceil((top + 5) / step) * step;

  const w = width - PAD.l - PAD.r;
  const h = H - PAD.t - PAD.b;
  const x = (t: number) => PAD.l + ((t - start) / (end - start)) * w;
  const y = (v: number) => PAD.t + h - (v / top) * h;

  const path = (k: string, which: 0 | 1) => {
    // Split into runs wherever readings are missing for a while (printer off, app restarted): no line across a gap.
    const runs: Array<Array<[number, number]>> = [];
    let run: Array<[number, number]> = [];
    let prevT = -Infinity;
    for (const s of shown) {
      const v = s.r[k]?.[which];
      if (v == null || s.t - prevT > GAP_MS) {
        if (run.length) runs.push(run);
        run = [];
      }
      if (v == null) continue;
      run.push([s.t, v]);
      prevT = s.t;
    }
    if (run.length) runs.push(run);
    return runs
      .map((points) => {
        const xy = points.map(([t, v]): [number, number] => [x(t), y(v)]);
        // Targets jump, so they are drawn as steps.
        if (which === 1) return xy.map(([px, py], i) => (i === 0 ? `M${px.toFixed(1)},${py.toFixed(1)}` : `H${px.toFixed(1)}V${py.toFixed(1)}`)).join("");
        return smoothPath(unhold(points).map(([t, v]): [number, number] => [x(t), y(v)]));
      })
      .join("");
  };

  const yTicks = Array.from({ length: top / step + 1 }, (_, i) => i * step).filter((_, i, all) => all.length <= 7 || i % 2 === 0);
  const tickEvery = minutes <= 5 ? 1 : minutes <= 15 ? 3 : 5;
  const xTicks: number[] = [];
  for (let t = Math.ceil(start / (tickEvery * 60_000)) * tickEvery * 60_000; t <= end; t += tickEvery * 60_000) xTicks.push(t);
  const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  const at = hover !== null ? shown[hover] : null;
  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (shown.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const t = start + ((e.clientX - rect.left - PAD.l) / w) * (end - start);
    let best = 0;
    for (let i = 1; i < shown.length; i++) if (Math.abs(shown[i]!.t - t) < Math.abs(shown[best]!.t - t)) best = i;
    setHover(best);
  };

  return (
    <div ref={box} className="relative">
      {shown.length < 2 ? (
        <div className="flex items-center justify-center text-[0.85rem] text-faint" style={{ height: H }}>
          Gathering readings…
        </div>
      ) : (
        <svg width={width} height={H} className="block touch-none select-none" onPointerMove={move} onPointerLeave={() => setHover(null)} role="img" aria-label={`Temperatures over the last ${minutes} minutes`}>
          {yTicks.map((v) => (
            <g key={v}>
              <line x1={PAD.l} x2={width - PAD.r} y1={y(v)} y2={y(v)} stroke="var(--color-rule)" strokeDasharray={v === 0 ? undefined : "2 4"} />
              <text x={PAD.l - 6} y={y(v) + 3.5} textAnchor="end" className="fill-faint font-mono text-[10px]">
                {v}
              </text>
            </g>
          ))}
          {xTicks.map((t) => (
            <text key={t} x={x(t)} y={H - 5} textAnchor="middle" className="fill-faint font-mono text-[10px]">
              {clock(t)}
            </text>
          ))}
          {series.map((s) => (
            <path key={`${s.key}-target`} d={path(s.key, 1)} fill="none" stroke={colourOf(s.key)} strokeWidth={1.25} strokeDasharray="5 4" opacity={0.6} />
          ))}
          {series.map((s) => (
            <path key={s.key} d={path(s.key, 0)} fill="none" stroke={colourOf(s.key)} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {series.map((s) => {
            const last = shown.at(-1)?.r[s.key];
            return last ? <circle key={`${s.key}-dot`} cx={x(end)} cy={y(last[0])} r={3} fill={colourOf(s.key)} stroke="var(--color-card)" strokeWidth={1.5} /> : null;
          })}
          {at && (
            <g>
              <line x1={x(at.t)} x2={x(at.t)} y1={PAD.t} y2={PAD.t + h} stroke="var(--color-quiet)" strokeWidth={1} />
              {series.map((s) => {
                const v = at.r[s.key];
                return v ? <circle key={s.key} cx={x(at.t)} cy={y(v[0])} r={3.5} fill={colourOf(s.key)} stroke="var(--color-card)" strokeWidth={1.5} /> : null;
              })}
            </g>
          )}
        </svg>
      )}
      {at && (
        <div
          className="px pointer-events-none absolute top-2 z-10 min-w-[9rem] bg-card px-2.5 py-2 text-[0.78rem] shadow-sm [--px-c:var(--color-rule)]"
          style={x(at.t) > width / 2 ? { right: width - x(at.t) + 10 } : { left: x(at.t) + 10 }}
        >
          <div className="mb-1 font-mono text-faint">{new Date(at.t).toLocaleTimeString()}</div>
          {series.map((s) => {
            const v = at.r[s.key];
            return v ? (
              <div key={s.key} className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-1.5">
                  <span aria-hidden className="h-2 w-2 rounded-[2px]" style={{ background: colourOf(s.key) }} />
                  {s.label}
                </span>
                <span className="tnum font-mono font-semibold">
                  {v[0]}°{v[1] !== null && <span className="font-normal text-faint"> / {v[1]}°</span>}
                </span>
              </div>
            ) : null;
          })}
        </div>
      )}
    </div>
  );
}

/**
 * A printer often repeats its last reading for a few seconds, then jumps:
 * drawn as is, that is a staircase. Keep only the first reading of a short
 * held run, so the line ramps between real changes; a long one (it sits at
 * its target) keeps both ends and stays flat.
 */
function unhold(points: Array<[number, number]>): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < points.length; ) {
    let j = i;
    while (j + 1 < points.length && points[j + 1]![1] === points[i]![1]) j++;
    out.push(points[i]!);
    if (j > i && (points[j]![0] - points[i]![0] > HOLD_MS || j === points.length - 1)) out.push(points[j]!);
    i = j + 1;
  }
  return out;
}

/** A smooth line through the points that never overshoots them (monotone cubic, Fritsch–Carlson). */
function smoothPath(p: Array<[number, number]>): string {
  const n = p.length;
  if (n === 0) return "";
  const f = (v: number) => v.toFixed(1);
  if (n < 3) return p.map(([px, py], i) => `${i ? "L" : "M"}${f(px)},${f(py)}`).join("");
  const dx: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(p[i + 1]![0] - p[i]![0] || 1e-6);
    m.push((p[i + 1]![1] - p[i]![1]) / dx[i]!);
  }
  const tan: number[] = [m[0]!];
  for (let i = 1; i < n - 1; i++) tan.push(m[i - 1]! * m[i]! <= 0 ? 0 : (3 * (dx[i - 1]! + dx[i]!)) / ((2 * dx[i]! + dx[i - 1]!) / m[i - 1]! + (dx[i]! + 2 * dx[i - 1]!) / m[i]!));
  tan.push(m[n - 2]!);
  let d = `M${f(p[0]![0])},${f(p[0]![1])}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = p[i]!;
    const [x1, y1] = p[i + 1]!;
    const h = dx[i]! / 3;
    d += `C${f(x0 + h)},${f(y0 + tan[i]! * h)} ${f(x1 - h)},${f(y1 - tan[i + 1]! * h)} ${f(x1)},${f(y1)}`;
  }
  return d;
}

/**
 * A heater's reading as Fluidd shows it beside its setting: the actual
 * temperature large in the heater's colour, "/ target" faded after it, and
 * a faded wash of the colour filling up as it nears its target.
 */
export function HeatReadout({ heater, now, target, className = "" }: { heater: string; now: number | null | undefined; target: number | null | undefined; className?: string }) {
  if (now == null || !Number.isFinite(now)) return null;
  const on = target != null && target > 0;
  const share = on ? Math.max(0, Math.min(1, now / target)) : 0;
  const colour = colourOf(heater);
  return (
    <span
      className={`tnum relative inline-flex min-w-[6.5rem] items-baseline justify-end gap-0.5 overflow-hidden rounded-[3px] px-2 py-1 font-mono ${className}`}
      title={on ? `${now.toFixed(1)} °C, heating to ${Math.round(target)} °C` : `${now.toFixed(1)} °C, heater off`}
    >
      <span aria-hidden className="absolute inset-0" style={{ background: colour, opacity: 0.08 }} />
      <span aria-hidden className="absolute inset-y-0 left-0 transition-[width] duration-700" style={{ width: `${share * 100}%`, background: colour, opacity: 0.22 }} />
      <span className="relative text-[1rem] font-bold" style={{ color: on ? colour : undefined }}>
        {now.toFixed(1)}°
      </span>
      <span className="relative text-[0.8rem] text-faint">/{on ? `${Math.round(target)}°` : "off"}</span>
    </span>
  );
}
