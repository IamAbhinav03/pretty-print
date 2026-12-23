import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { BackSide, ConeGeometry, Group, Mesh, MeshBasicMaterial, type PerspectiveCamera, type Vector3 } from "three";

import { plateFileUrl } from "@client/lib/api";
import { makeBed } from "@client/three/bed";
import { FOV, frame } from "@client/three/framing";
import { GROUPS, GROUP_OF, type FeatureGroup } from "@client/three/gcode/features";
import { loadToolpaths, type LoadError } from "@client/three/gcode/load";
import type { Toolpaths } from "@client/three/gcode/parse";
import { HEAT_COLOURS, layerTimeRange, makeToolpaths, type ColourMode } from "@client/three/gcode/toolpaths";
import type { LoadPhase } from "@client/three/gcode/worker";
import { disposeTree } from "@client/three/ink";
import { LetScroll } from "@client/three/let-scroll";
import { Button } from "@client/ui/button";
import { PixelIcon } from "@client/ui/pixel/icons";
import { PercentBar } from "@client/ui/progress";
import { EmptyState } from "@client/ui/scene/empty-state";
import { Select } from "@client/ui/select";
import { formatDuration, formatGrams } from "@shared/format";
import type { PrinterBed } from "@shared/geometry/printers";

/*
 * A sliced plate, like a slicer's preview: every line of plastic in its
 * place, coloured by what it is for (or by filament). Turn it round, zoom
 * in, and drag through the layers on the right and through the moves of the
 * top layer along the bottom. ↑↓ and ←→ do the same once it has focus.
 *
 * The toolpaths load in a worker with real progress; moving a slider only
 * changes three numbers on the GPU, so big plates stay smooth.
 *
 * Loaded lazily: it pulls in three.js.
 */

export type SlicedViewProps = {
  code: string;
  /** Changes whenever the sliced file does, e.g. the revision and when it was sliced. */
  fileKey: string;
  bed: PrinterBed;
  /** The plate's filament colour, for "Colour by filament". */
  colourHex: string;
  /** "PLA, Black", for the key. */
  filament?: string;
  seconds?: number | null;
  grams?: number | null;
  /** Kept for callers; the list now starts open on any screen but a phone. */
  compact?: boolean;
  className?: string;
};

type Load = { status: "loading"; fraction: number; phase: LoadPhase } | { status: "ready"; toolpaths: Toolpaths } | { status: "error"; message: string };

const PHASE_WORDS: Record<LoadPhase, string> = { download: "Fetching the sliced file", unzip: "Unpacking it", parse: "Reading the toolpaths" };

export default function SlicedView({ code, fileKey, className = "", ...rest }: SlicedViewProps) {
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<Load>({ status: "loading", fraction: 0, phase: "download" });

  useEffect(() => {
    let live = true;
    setLoad({ status: "loading", fraction: 0, phase: "download" });
    let last = 0;
    const { promise, stop } = loadToolpaths(plateFileUrl(code), `${code}:${fileKey}`, (fraction, phase) => {
      // A few updates a second is plenty for a bar.
      const now = performance.now();
      if (!live || (now - last < 80 && fraction < 1)) return;
      last = now;
      setLoad({ status: "loading", fraction, phase });
    });
    promise.then(
      (toolpaths) => live && setLoad({ status: "ready", toolpaths }),
      (error: LoadError) => live && setLoad({ status: "error", message: error.message || "The sliced file could not be read." }),
    );
    return () => {
      live = false;
      stop();
    };
  }, [code, fileKey, attempt]);

  return (
    <div className={`relative size-full ${className}`}>
      {load.status === "ready" ? (
        load.toolpaths.extrusions.count > 0 ? (
          <Preview toolpaths={load.toolpaths} {...rest} />
        ) : (
          <Centre>
            <EmptyState art="no-results" title="Nothing to show" size="s">
              The sliced file has no printing moves in it.
            </EmptyState>
          </Centre>
        )
      ) : load.status === "error" ? (
        <Centre>
          <EmptyState
            art="error"
            title="Could not show the slice"
            size="s"
            action={
              <Button icon="refresh" size="s" onClick={() => setAttempt((n) => n + 1)}>
                Try again
              </Button>
            }
          >
            {load.message}
          </EmptyState>
        </Centre>
      ) : (
        <Centre>
          <div className="flex w-[min(20rem,80%)] flex-col items-center gap-3">
            <EmptyState art="loading" title={PHASE_WORDS[load.phase]} size="s" className="!py-0" />
            <PercentBar percent={load.fraction * 100} className="w-full" />
            <span className="tnum font-mono text-[0.8rem] text-quiet">{Math.round(load.fraction * 100)}%</span>
          </div>
        </Centre>
      )}
    </div>
  );
}

function Centre({ children }: { children: ReactNode }) {
  return <div className="absolute inset-0 grid place-items-center p-4">{children}</div>;
}

/* ---------- the preview itself ---------- */

/** "38s", "4m 12s", "1h 5m": a layer's time, closer than formatDuration. */
export function shortTime(seconds: number): string {
  const s = Math.round(seconds);
  if (s < 60) return `${s}s`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${s % 60}s`;
}

/** "0.42 g", "12.3 g", "<0.01 g". */
const gramsOf = (g: number) => (g < 0.01 ? "<0.01 g" : g < 10 ? `${g.toFixed(2)} g` : `${g.toFixed(1)} g`);
/** "1.24 m", "36 cm". */
const lengthOf = (mm: number) => (mm >= 1000 ? `${(mm / 1000).toFixed(2)} m` : `${Math.round(mm / 10)} cm`);

const calm = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const roomy = () => typeof window !== "undefined" && window.matchMedia("(min-width: 640px)").matches;

function Preview({ toolpaths: t, bed, colourHex, filament, seconds, grams, compact }: Omit<SlicedViewProps, "code" | "fileKey" | "className"> & { toolpaths: Toolpaths }) {
  const layers = t.layerZ.length;
  const movesIn = (layer: number) => t.layerMoves[layer] ?? 0;
  const [low, setLow] = useState(0);
  const [high, setHigh] = useState(layers - 1);
  const [order, setOrder] = useState(movesIn(layers - 1) - 1);
  const [hidden, setHidden] = useState<ReadonlySet<FeatureGroup>>(() => new Set());
  const [mode, setMode] = useState<ColourMode>("feature");
  const [travel, setTravel] = useState(false);
  const [keyOpen, setKeyOpen] = useState(() => roomy());

  // One filament: the plate's colour on whichever toolhead or nozzle prints it (T1 on a U1's second
  // toolhead), not the file's colour for that slot, which is often a stand-in white. Several: the file's own.
  const single = t.tools.length <= 1;
  const drawing = useMemo(() => makeToolpaths(t, single ? [colourHex] : [colourHex, ...t.info.filamentColours.slice(1)]), [t, colourHex, single]);
  useEffect(() => () => drawing.dispose(), [drawing]);

  /** A new top layer shows all of its moves, as in a slicer. */
  const setRange = (nextLow: number, nextHigh: number) => {
    const lo = Math.max(0, Math.min(nextLow, layers - 1));
    const hi = Math.max(lo, Math.min(nextHigh, layers - 1));
    setLow(lo);
    if (hi !== high) setOrder(movesIn(hi) - 1);
    setHigh(hi);
  };
  const topMoves = movesIn(high);
  const scrubbing = order < topMoves - 1;
  const nozzle = scrubbing && order >= 0 ? drawing.positionAt(high, order) : null;

  const present = useMemo(() => {
    const groups = new Set<FeatureGroup>();
    t.featureCounts.forEach((n, i) => n > 0 && groups.add(GROUP_OF[i]!));
    return GROUPS.filter((g) => groups.has(g.group));
  }, [t]);

  // What each feature, filament and layer takes, as a slicer lists it.
  const usage = useMemo(() => {
    const groups = new Map<FeatureGroup, { seconds: number; mm: number }>();
    t.featureSeconds.forEach((sec, i) => {
      const g = groups.get(GROUP_OF[i]!) ?? { seconds: 0, mm: 0 };
      g.seconds += sec;
      g.mm += t.featureFilament[i] ?? 0;
      groups.set(GROUP_OF[i]!, g);
    });
    const totalMm = t.toolFilament.reduce((a, b) => a + b, 0);
    const layerTotal = t.layerSeconds.reduce((a, b) => a + b, 0);
    return { groups, totalMm, layerTotal, range: layerTimeRange(t.layerSeconds) };
  }, [t]);
  const toggle = (group: FeatureGroup) =>
    setHidden((was) => {
      const next = new Set(was);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey) return;
    const step = e.shiftKey ? 10 : 1;
    if (e.key === "ArrowUp") setRange(low, high + step);
    else if (e.key === "ArrowDown") setRange(low, Math.max(low, high - step));
    else if (e.key === "ArrowRight") setOrder((o) => Math.min(topMoves - 1, o + step));
    else if (e.key === "ArrowLeft") setOrder((o) => Math.max(0, o - step));
    else return;
    e.preventDefault();
  };

  const time = seconds ?? t.info.seconds;
  const weight = grams ?? t.info.grams;
  /** Grams per mm of filament fed, from the slicer's total weight. */
  const perMm = weight != null && usage.totalMm > 0 ? weight / usage.totalMm : null;
  const featureTime = usage.layerTotal || time || 0;
  const totals = useMemo(() => {
    const amount = (mm: number, g: number | null) => (g != null ? formatGrams(g) : perMm ? gramsOf(mm * perMm) : lengthOf(mm));
    const support = usage.groups.get("support");
    const all = weight != null ? formatGrams(weight) : usage.totalMm > 0 ? lengthOf(usage.totalMm) : "—";
    if (!support || support.mm <= 0) return { all, withoutSupport: null, supportTime: null };
    const restMm = Math.max(0, usage.totalMm - support.mm);
    const fullTime = time ?? usage.layerTotal;
    return {
      all,
      withoutSupport: amount(restMm, perMm ? restMm * perMm : null),
      supportTime: fullTime && support.seconds > 0 ? formatDuration(Math.max(0, fullTime - support.seconds)) : null,
    };
  }, [usage, weight, perMm, time]);
  const zOf = (layer: number) => t.layerZ[layer] ?? 0;

  return (
    <div
      tabIndex={0}
      onKeyDown={onKey}
      aria-label="Sliced preview. Drag to turn it round, scroll to zoom. Up and down arrows change the top layer, left and right step through its moves."
      className="absolute inset-0 outline-none focus-visible:ring-[3px] focus-visible:ring-link/60 focus-visible:ring-inset"
    >
      <div className="absolute inset-0 cursor-grab active:cursor-grabbing">
        <Canvas flat dpr={[1, 2]} frameloop="demand" camera={{ fov: FOV, up: [0, 0, 1] }} gl={{ antialias: true }}>
          <Bed bed={bed} />
          <primitive object={drawing.object} dispose={null} />
          <Apply drawing={drawing} low={low} high={high} order={order} hidden={hidden} mode={mode} travel={travel} />
          <Nozzle at={nozzle} />
          <Controls bounds={t.bounds} />
          <LetScroll />
        </Canvas>
      </div>

      {/* Top left: how it is coloured, each kind of line with what it takes, and the totals. */}
      <div className={`pointer-events-none absolute left-2.5 top-2.5 flex max-h-[calc(100%-5.5rem)] w-[min(19.5rem,calc(100%-6.5rem))] flex-col sm:left-3 sm:top-3`}>
        <div className="px pointer-events-auto flex min-h-0 flex-col gap-2 bg-card/95 p-2.5">
          <div className="flex items-center gap-1.5">
            <Select
              label="Colour by"
              hideLabel
              size="s"
              value={mode}
              onChange={setMode}
              className="min-w-0 flex-1"
              options={[
                { value: "feature", label: "Line type" },
                { value: "filament", label: "Filament colour" },
                { value: "time", label: "Time by layer" },
              ]}
            />
            <button
              type="button"
              aria-expanded={keyOpen}
              onClick={() => setKeyOpen((o) => !o)}
              className="inline-flex size-8 flex-none items-center justify-center text-quiet hover:text-text"
              title={keyOpen ? "Fold the list away" : "Show the list"}
            >
              <PixelIcon name={keyOpen ? "up" : "down"} size={14} label={keyOpen ? "Fold the list away" : "Show the list"} />
            </button>
          </div>
          {keyOpen && (
            <div className="flex min-h-0 flex-col gap-2 overflow-y-auto">
              {mode === "time" && (
                <div className="flex flex-col gap-1">
                  <span aria-hidden className="h-2.5 rounded-full border-2 border-text" style={{ background: `linear-gradient(90deg, ${HEAT_COLOURS.join(", ")})` }} />
                  <span className="tnum flex justify-between font-mono text-[0.72rem] text-quiet">
                    <span>{shortTime(usage.range.min)}</span>
                    <span className="font-sans">a layer</span>
                    <span>{shortTime(usage.range.max)}</span>
                  </span>
                </div>
              )}
              {mode === "filament" && (
                <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-[0.78rem]">
                  {(t.tools.length ? t.tools : [0]).map((n) => (
                    <li key={n} className="tnum flex items-center gap-2 px-1.5">
                      <span aria-hidden className="size-3.5 flex-none rounded-[4px_2px_4px_3px] border-2 border-text" style={{ background: single || n === 0 ? colourHex : (t.info.filamentColours[n] ?? colourHex) }} />
                      <span className="min-w-0 flex-1 truncate font-semibold">{t.tools.length > 1 ? `Filament ${n + 1}` : (filament ?? "Filament")}</span>
                      <span className="font-mono text-quiet">{perMm ? gramsOf((t.toolFilament[n] ?? 0) * perMm) : lengthOf(t.toolFilament[n] ?? 0)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <table className="tnum w-full border-collapse text-[0.78rem]" aria-label="Line types: show or hide each, and what each takes">
                <thead>
                  <tr className="text-[0.68rem] text-faint">
                    <th className="pb-0.5 pl-1.5 text-left font-semibold">Line type</th>
                    <th className="pb-0.5 pl-2 text-right font-semibold">Time</th>
                    <th className="pb-0.5 pl-2 text-right font-semibold">Filament</th>
                    <th className="w-7 pb-0.5"><span className="sr-only">Show</span></th>
                  </tr>
                </thead>
                <tbody>
                  {present.map((g) => {
                    const use = usage.groups.get(g.group);
                    return (
                      <LineRow
                        key={g.group}
                        label={g.label}
                        on={!hidden.has(g.group)}
                        colour={mode === "feature" ? g.colour : null}
                        onToggle={() => toggle(g.group)}
                        time={use && use.seconds > 0 ? shortTime(use.seconds) : "—"}
                        share={use && featureTime ? `${Math.round((use.seconds / featureTime) * 100)}% of the time` : undefined}
                        amount={use && use.mm > 0 ? (perMm ? gramsOf(use.mm * perMm) : lengthOf(use.mm)) : "—"}
                      />
                    );
                  })}
                  {t.travels.count > 0 && <LineRow label="Travel" line on={travel} colour={mode === "feature" ? "#2f4bff" : null} onToggle={() => setTravel((v) => !v)} time="" amount="" />}
                </tbody>
              </table>
              <dl className="tnum m-0 grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 border-t-2 border-text/80 px-1.5 pt-2 text-[0.8rem]">
                <dt className="font-semibold">Total filament</dt>
                <dd className="m-0 text-right font-mono font-semibold">{totals.all}</dd>
                {totals.withoutSupport && (
                  <>
                    <dt className="text-quiet">Without supports</dt>
                    <dd className="m-0 text-right font-mono text-quiet">{totals.withoutSupport}</dd>
                  </>
                )}
                <dt className="font-semibold">Total time</dt>
                <dd className="m-0 text-right font-mono font-semibold">{time != null ? formatDuration(time) : usage.layerTotal ? shortTime(usage.layerTotal) : "—"}</dd>
                {totals.supportTime && (
                  <>
                    <dt className="text-quiet">Without supports</dt>
                    <dd className="m-0 text-right font-mono text-quiet">{totals.supportTime}</dd>
                  </>
                )}
              </dl>
            </div>
          )}
        </div>
      </div>

      {/* Right: the layers. */}
      <LayerSlider
        count={layers}
        low={low}
        high={high}
        onChange={setRange}
        label={(i) => `${i + 1}`}
        detail={(i) => `${zOf(i).toFixed(2)} mm · ${shortTime(t.layerSeconds[i] ?? 0)}`}
        className="absolute bottom-[4.75rem] right-2 top-6 sm:right-3"
      />

      {/* Bottom: the moves of the top layer. */}
      <div className="absolute bottom-2.5 left-2.5 right-2.5 sm:bottom-3 sm:left-3 sm:right-3">
        <MoveScrubber count={topMoves} value={order} onChange={setOrder} layer={high + 1} />
      </div>
    </div>
  );
}

/** One kind of line: its colour, what it takes, and an eye to show or hide it. */
function LineRow({ label, on, colour, line, onToggle, time, share, amount }: { label: string; on: boolean; colour: string | null; line?: boolean; onToggle: () => void; time: string; share?: string; amount: string }) {
  return (
    <tr className={on ? "text-text" : "text-faint"}>
      <td className="py-[3px] pl-1.5">
        <span className="flex min-w-0 items-center gap-2 font-semibold">
          {colour && (
            <span
              aria-hidden
              className={`flex-none border-2 border-text ${line ? "h-[6px] w-4 rounded-full" : "size-3.5 rounded-[4px_2px_4px_3px]"}`}
              style={{ background: on ? colour : "transparent", borderColor: on ? undefined : "currentColor" }}
            />
          )}
          <span className={`truncate ${on ? "" : "line-through decoration-2"}`}>{label}</span>
        </span>
      </td>
      <td className="whitespace-nowrap py-[3px] pl-2 text-right font-mono text-[0.72rem] text-quiet" title={share}>
        {time}
      </td>
      <td className="whitespace-nowrap py-[3px] pl-2 text-right font-mono text-[0.72rem] text-quiet">{amount}</td>
      <td className="py-[3px] pl-1 text-right">
        <button
          type="button"
          aria-pressed={on}
          onClick={onToggle}
          title={on ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          className={`inline-grid size-6 place-items-center rounded-[6px_3px_5px_4px] hover:bg-text/[0.08] ${on ? "text-text" : "text-faint"}`}
        >
          <PixelIcon name={on ? "eye" : "eye-off"} size={14} label={on ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`} />
        </button>
      </td>
    </tr>
  );
}

/* ---------- inside the canvas ---------- */

function Apply({ drawing, low, high, order, hidden, mode, travel }: { drawing: ReturnType<typeof makeToolpaths>; low: number; high: number; order: number; hidden: ReadonlySet<FeatureGroup>; mode: ColourMode; travel: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => {
    drawing.setRange(low, high, order);
    invalidate();
  }, [drawing, low, high, order, invalidate]);
  useLayoutEffect(() => {
    drawing.setHidden(hidden);
    invalidate();
  }, [drawing, hidden, invalidate]);
  useLayoutEffect(() => {
    drawing.setColourMode(mode);
    invalidate();
  }, [drawing, mode, invalidate]);
  useLayoutEffect(() => {
    drawing.setTravel(travel);
    invalidate();
  }, [drawing, travel, invalidate]);
  return null;
}

/** Where the nozzle is while you step through a layer: a little marker-drawn nozzle. */
function Nozzle({ at }: { at: [number, number, number] | null }) {
  const invalidate = useThree((s) => s.invalidate);
  const group = useMemo(() => {
    const g = new Group();
    const cone = new ConeGeometry(1.5, 4, 6);
    cone.rotateX(-Math.PI / 2);
    cone.translate(0, 0, 2);
    // The bed and the toolpaths are drawn in the transparent pass, after anything opaque. Without
    // depth testing the nozzle writes no depth, so as an opaque mesh it was painted over by the bed
    // and looked sunk into it. In the same pass with a higher render order it is drawn last, on top.
    const look = { toneMapped: false, depthTest: false, depthWrite: false, transparent: true } as const;
    const fill = new Mesh(cone, new MeshBasicMaterial({ color: "#ffd23f", ...look }));
    const outline = new Mesh(cone, new MeshBasicMaterial({ color: "#17142e", side: BackSide, ...look }));
    outline.scale.setScalar(1.22);
    fill.renderOrder = 11;
    outline.renderOrder = 10;
    g.add(outline, fill);
    g.userData.cone = cone;
    return g;
  }, []);
  useEffect(
    () => () => {
      (group.userData.cone as ConeGeometry).dispose();
      group.traverse((n) => n instanceof Mesh && (n.material as MeshBasicMaterial).dispose());
    },
    [group],
  );
  useLayoutEffect(() => {
    group.visible = Boolean(at);
    if (at) group.position.set(at[0], at[1], at[2]);
    invalidate();
  }, [group, at?.[0], at?.[1], at?.[2], invalidate]);
  // The same size on screen however far you zoom.
  useFrame(({ camera }) => {
    if (group.visible) group.scale.setScalar(Math.max(0.3, camera.position.distanceTo(group.position) * 0.0075));
  });
  return <primitive object={group} dispose={null} />;
}

function Bed({ bed }: { bed: PrinterBed }) {
  const [mesh, setMesh] = useState<Mesh | null>(null);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    let live = true;
    let made: Mesh | null = null;
    void makeBed(bed).then((m) => {
      made = m;
      if (live) {
        setMesh(m);
        invalidate();
      } else disposeTree(m);
    });
    return () => {
      live = false;
      if (made) disposeTree(made);
    };
  }, [bed, invalidate]);
  return mesh && <primitive object={mesh} dispose={null} />;
}

/** Look at the print from the front, a little above; turn round its middle. */
function Controls({ bounds }: { bounds: Toolpaths["bounds"] }) {
  const get = useThree((s) => s.get);
  const invalidate = useThree((s) => s.invalidate);
  const controls = useThree((s) => s.controls) as { target?: Vector3; update?: () => void } | null;
  const tall = useThree((s) => s.size.width < s.size.height);

  useLayoutEffect(() => {
    if (!bounds) return;
    const { camera } = get();
    // A small print still shows a bit of bed round it.
    const middle = [0, 1].map((a) => (bounds.min[a]! + bounds.max[a]!) / 2);
    const half = [0, 1].map((a) => Math.max(28, (bounds.max[a]! - bounds.min[a]!) / 2 + 8));
    const box = {
      min: [middle[0]! - half[0]!, middle[1]! - half[1]!, 0] as [number, number, number],
      max: [middle[0]! + half[0]!, middle[1]! + half[1]!, Math.max(bounds.max[2], 10)] as [number, number, number],
    };
    const at = frame(camera as PerspectiveCamera, box, [0.5, -1, 0.8], 1.08, true);
    controls?.target?.copy(at);
    controls?.update?.();
    invalidate();
  }, [bounds, tall, get, invalidate, controls]);

  return (
    <OrbitControls
      makeDefault
      enableDamping={!calm()}
      dampingFactor={0.16}
      zoomToCursor
      screenSpacePanning
      minDistance={8}
      maxDistance={2400}
      maxPolarAngle={Math.PI * 0.495}
    />
  );
}

/* ---------- sliders ---------- */

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Two thumbs on one upright track: the lowest and highest layer shown.
 * Drag either (or tap the track to bring the nearer one there); arrow keys
 * move the one with focus, Page keys by ten.
 */
function LayerSlider({ count, low, high, onChange, label, detail, className = "" }: { count: number; low: number; high: number; onChange: (low: number, high: number) => void; label: (i: number) => string; detail: (i: number) => string; className?: string }) {
  const track = useRef<HTMLDivElement>(null);
  const held = useRef<"low" | "high" | null>(null);
  const top = count - 1;
  const at = (i: number) => (top > 0 ? 100 - (i / top) * 100 : 0);

  const valueAt = (clientY: number) => {
    const box = track.current!.getBoundingClientRect();
    return Math.round(clamp(1 - (clientY - box.top) / box.height, 0, 1) * top);
  };
  const set = (thumb: "low" | "high", v: number) => (thumb === "low" ? onChange(Math.min(v, high), high) : onChange(low, Math.max(v, low)));

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const v = valueAt(e.clientY);
    const thumb = (e.target as HTMLElement).dataset.thumb as "low" | "high" | undefined;
    held.current = thumb ?? (Math.abs(v - high) <= Math.abs(v - low) && v >= low ? "high" : v > high ? "high" : "low");
    e.currentTarget.setPointerCapture(e.pointerId);
    set(held.current, v);
    e.preventDefault();
  };
  const move = (e: PointerEvent<HTMLDivElement>) => held.current && set(held.current, valueAt(e.clientY));
  const up = () => (held.current = null);

  const keys = (thumb: "low" | "high") => (e: KeyboardEvent<HTMLButtonElement>) => {
    const v = thumb === "low" ? low : high;
    const next = { ArrowUp: v + 1, ArrowRight: v + 1, ArrowDown: v - 1, ArrowLeft: v - 1, PageUp: v + 10, PageDown: v - 10, Home: 0, End: top }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    set(thumb, clamp(next, 0, top));
  };

  const thumb = (which: "low" | "high") => {
    const v = which === "low" ? low : high;
    return (
      <button
        type="button"
        role="slider"
        data-thumb={which}
        aria-label={which === "high" ? "Top layer shown" : "Bottom layer shown"}
        aria-orientation="vertical"
        aria-valuemin={1}
        aria-valuemax={count}
        aria-valuenow={v + 1}
        aria-valuetext={`Layer ${v + 1} of ${count}, ${detail(v)}`}
        onKeyDown={keys(which)}
        className="group absolute left-1/2 z-[1] -translate-x-1/2 -translate-y-1/2 touch-none outline-none"
        style={{ top: `${at(v)}%` }}
      >
        <span
          data-thumb={which}
          className={`block h-[14px] w-[26px] rounded-[7px_5px_7px_6px] border-2 border-text ${which === "high" ? "bg-[#ffd23f]" : "bg-card"} shadow-[2px_2px_0_var(--color-text)] transition-transform motion-reduce:transition-none group-hover:scale-110 group-focus-visible:ring-[3px] group-focus-visible:ring-link/70 group-active:scale-95`}
        />
        <span
          data-thumb={which}
          className={`px pointer-events-none absolute right-[calc(100%+6px)] top-1/2 flex -translate-y-1/2 flex-col items-end whitespace-nowrap bg-card/95 px-1.5 py-0.5 leading-tight ${which === "low" && low === 0 && high > 0 ? "opacity-70" : ""}`}
        >
          <span className="tnum font-mono text-[0.8rem] font-bold text-text">
            {which === "high" && <span className="mr-1 font-sans text-[0.7rem] font-semibold text-quiet">Layer</span>}
            {label(v)}
          </span>
          <span className="tnum font-mono text-[0.68rem] text-quiet">{detail(v)}</span>
        </span>
      </button>
    );
  };

  return (
    <div className={`flex w-9 flex-col items-center ${className}`}>
      <div ref={track} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} className="relative w-full flex-1 cursor-pointer touch-none select-none">
        <span aria-hidden className="absolute inset-y-0 left-1/2 w-[8px] -translate-x-1/2 rounded-full border-2 border-text bg-card" />
        <span
          aria-hidden
          className="absolute left-1/2 w-[8px] -translate-x-1/2 rounded-full border-2 border-text bg-[repeating-linear-gradient(-45deg,#ffd23f_0_3px,#ffe68a_3px_6px)]"
          style={{ top: `${at(high)}%`, bottom: `${100 - at(low)}%` }}
        />
        {thumb("low")}
        {thumb("high")}
      </div>
    </div>
  );
}

/** One thumb along the bottom: how far through the top layer's moves. */
function MoveScrubber({ count, value, onChange, layer }: { count: number; value: number; onChange: (v: number) => void; layer: number }) {
  const track = useRef<HTMLDivElement>(null);
  const held = useRef(false);
  const top = count - 1;
  const share = top > 0 ? clamp(value / top, 0, 1) : 1;

  const valueAt = (clientX: number) => {
    const box = track.current!.getBoundingClientRect();
    return Math.round(clamp((clientX - box.left) / box.width, 0, 1) * top);
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || top < 0) return;
    held.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    onChange(valueAt(e.clientX));
    e.preventDefault();
  };
  const move = (e: PointerEvent<HTMLDivElement>) => held.current && onChange(valueAt(e.clientX));
  const up = () => (held.current = false);
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const next = { ArrowRight: value + 1, ArrowUp: value + 1, ArrowLeft: value - 1, ArrowDown: value - 1, PageUp: value + 10, PageDown: value - 10, Home: 0, End: top }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    onChange(clamp(next, 0, Math.max(0, top)));
  };

  return (
    <div className="px flex items-center gap-2 bg-card/95 py-1.5 pl-1.5 pr-3">
      <button type="button" onClick={() => onChange(clamp(value - 1, 0, Math.max(0, top)))} disabled={value <= 0} className="grid size-7 flex-none place-items-center text-text hover:bg-text/[0.06] disabled:opacity-30" aria-label="One move back">
        <PixelIcon name="left" size={12} />
      </button>
      <div
        ref={track}
        role="slider"
        tabIndex={0}
        aria-label={`Moves in layer ${layer}`}
        aria-valuemin={count ? 1 : 0}
        aria-valuemax={count}
        aria-valuenow={count ? value + 1 : 0}
        aria-valuetext={count ? `Move ${value + 1} of ${count}` : "No moves"}
        onKeyDown={keys}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        className="group relative h-7 min-w-0 flex-1 cursor-pointer touch-none select-none outline-none"
      >
        <span aria-hidden className="absolute inset-x-0 top-1/2 h-[8px] -translate-y-1/2 rounded-full border-2 border-text bg-card" />
        <span aria-hidden className="absolute left-0 top-1/2 h-[8px] -translate-y-1/2 rounded-full border-2 border-text bg-[repeating-linear-gradient(-45deg,#ff3d7f_0_3px,#ff8db3_3px_6px)]" style={{ width: `${share * 100}%` }} />
        <span
          aria-hidden
          className="absolute top-1/2 block h-[22px] w-[14px] -translate-x-1/2 -translate-y-1/2 rounded-[5px_7px_6px_7px] border-2 border-text bg-[#ff3d7f] shadow-[2px_2px_0_var(--color-text)] transition-transform motion-reduce:transition-none group-hover:scale-110 group-focus-visible:ring-[3px] group-focus-visible:ring-link/70"
          style={{ left: `${share * 100}%` }}
        />
      </div>
      <button type="button" onClick={() => onChange(clamp(value + 1, 0, Math.max(0, top)))} disabled={value >= top} className="grid size-7 flex-none place-items-center text-text hover:bg-text/[0.06] disabled:opacity-30" aria-label="One move on">
        <PixelIcon name="right" size={12} />
      </button>
      <span className="tnum hidden w-[9.5rem] flex-none text-right font-mono text-[0.78rem] text-quiet sm:block">{count ? `Move ${(value + 1).toLocaleString()} of ${count.toLocaleString()}` : "No moves"}</span>
      <span className="tnum w-[4.5rem] flex-none text-right font-mono text-[0.78rem] text-quiet sm:hidden">{count ? `${value + 1}/${count}` : "–"}</span>
    </div>
  );
}
