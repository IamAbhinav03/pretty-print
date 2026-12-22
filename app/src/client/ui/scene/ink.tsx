import { createContext, useContext, useMemo, type CSSProperties, type ReactNode } from "react";

import { isAccentName, isHexAccent } from "@shared/printer-look";

import { framesOf, genomeOf, paletteOf, type FrameName } from "../creature/genome";
import { SpritePaths } from "../pixel/sprite";
import { WOBBLE_URL, useWobble } from "../wobble";

/*
 * The marker kit the scenes and spot drawings are drawn with: ink lines that
 * bow a hair, marker fills that slip a little off the line, pencil hatching,
 * the boiling-line jitter, and the small CSS animations that bring the
 * drawings to life.
 *
 * Every drawing sits inside an element with the class `ppsc`, which sets the
 * tone through three custom properties:
 *
 *   --sc-ink     the line colour
 *   --sc-paper   what a shape is filled with under its marker (it hides what is behind)
 *   --sc-glint   the shine on glass and plastic
 *
 * (and --sc-pencil, --sc-drop and --sc-pale, the surface greys MK names).
 * A tone class beside it fills them in from the theme's tokens (see INK_CSS):
 * `ppsc-spot` for drawings on a card, `ppsc-soft` for a scene faded onto the
 * page and `ppsc-night` for one on the chrome. On a dark theme a soft scene
 * draws like a night one: light ink over that theme's page, with its glows
 * lit (anything in `ppsc-dark` shows only then, anything in `ppsc-light`
 * only by day). The marker fills stay vivid in every theme.
 *
 * Motion runs only inside `.ppsc-live` and only when the person has not asked
 * for reduced motion.
 */

/**
 * The kit's colours, as CSS so they follow the theme: the line, two greys for
 * surfaces (pencil, the darker; drop, the paler) and a pale one for plastic,
 * all set by the tone class (INK_CSS), and the theme's own markers.
 */
export const MK = {
  ink: "var(--sc-ink)",
  pencil: "var(--sc-pencil)",
  drop: "var(--sc-drop)",
  pale: "var(--sc-pale)",
  blue: "var(--color-marker-blue)",
  sky: "var(--color-marker-sky)",
  yellow: "var(--color-marker-yellow)",
  pink: "var(--color-marker-pink)",
  mint: "var(--color-marker-mint)",
  orange: "var(--color-marker-orange)",
  violet: "var(--color-marker-violet)",
  oops: "var(--color-oops)",
} as const;

/** A printer's accent as a CSS colour: a marker by name, or its own "#rrggbb". */
export function accentCss(accent: string): string {
  if (isAccentName(accent)) return MK[accent];
  return isHexAccent(accent) ? accent : MK.orange;
}

/** The marker colours, in the order things cycle through them. */
export const MARKERS = [MK.yellow, MK.pink, MK.sky, MK.mint, MK.orange, MK.violet, MK.blue] as const;

/* ---------- numbers that look hand-made but never change ---------- */

const f = (v: number) => String(Math.round(v * 10) / 10);

/** A steady number in [0, 1) from any numbers: the same input always gives the same output. */
export function hash(...n: number[]): number {
  let s = 0;
  for (let i = 0; i < n.length; i += 1) s += n[i]! * (12.9898 + i * 7.233);
  const x = Math.sin(s) * 43758.5453;
  return x - Math.floor(x);
}
/** A steady number in [-1, 1]. */
export const jit = (...n: number[]) => hash(...n) * 2 - 1;

export type Pt = readonly [number, number];

/* ---------- paths ---------- */

/** The rest of a line from a to b (no move-to), bowing slightly. */
function bowTo(ax: number, ay: number, bx: number, by: number, bow: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  const k = jit(ax + bx * 0.7, ay + by * 1.3) * Math.min(2.2, 0.6 + len * 0.02) * bow;
  return `Q${f((ax + bx) / 2 - (dy / len) * k)} ${f((ay + by) / 2 + (dx / len) * k)} ${f(bx)} ${f(by)}`;
}

/** One marker stroke from a to b. */
export function line(ax: number, ay: number, bx: number, by: number, bow = 1) {
  return `M${f(ax)} ${f(ay)}${bowTo(ax, ay, bx, by, bow)}`;
}

/** Straight-ish sides through these corners. */
export function poly(pts: readonly Pt[], closed = true, bow = 1) {
  let d = `M${f(pts[0]![0])} ${f(pts[0]![1])}`;
  const n = pts.length;
  for (let i = 0; i < (closed ? n : n - 1); i += 1) {
    const [ax, ay] = pts[i]!;
    const [bx, by] = pts[(i + 1) % n]!;
    d += bowTo(ax, ay, bx, by, bow);
  }
  return closed ? `${d}Z` : d;
}

/** A box whose corners are each rounded a little differently, like one drawn by hand. */
export function rbox(x: number, y: number, w: number, h: number, r = 6, bow = 1) {
  const rr = (i: number) => Math.max(0.5, Math.min(r * (0.55 + hash(x, y, i) * 0.9), w / 2, h / 2));
  const [a, b, c, e] = [rr(1), rr(2), rr(3), rr(4)];
  const x1 = x + w;
  const y1 = y + h;
  return (
    `M${f(x + a)} ${f(y)}${bowTo(x + a, y, x1 - b, y, bow)}Q${f(x1)} ${f(y)} ${f(x1)} ${f(y + b)}` +
    `${bowTo(x1, y + b, x1, y1 - c, bow)}Q${f(x1)} ${f(y1)} ${f(x1 - c)} ${f(y1)}` +
    `${bowTo(x1 - c, y1, x + e, y1, bow)}Q${f(x)} ${f(y1)} ${f(x)} ${f(y1 - e)}` +
    `${bowTo(x, y1 - e, x, y + a, bow)}Q${f(x)} ${f(y)} ${f(x + a)} ${f(y)}Z`
  );
}

/** A smooth curve through points (Catmull-Rom). */
export function smooth(pts: readonly Pt[], closed = false, tension = 1) {
  const n = pts.length;
  const P = (i: number) => (closed ? pts[((i % n) + n) % n]! : pts[Math.max(0, Math.min(n - 1, i))]!);
  let d = `M${f(pts[0]![0])} ${f(pts[0]![1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i += 1) {
    const p0 = P(i - 1);
    const p1 = P(i);
    const p2 = P(i + 1);
    const p3 = P(i + 2);
    const t = tension / 6;
    d += `C${f(p1[0] + (p2[0] - p0[0]) * t)} ${f(p1[1] + (p2[1] - p0[1]) * t)} ${f(p2[0] - (p3[0] - p1[0]) * t)} ${f(p2[1] - (p3[1] - p1[1]) * t)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return closed ? `${d}Z` : d;
}

/** A closed, slightly lumpy oval. */
export function blob(cx: number, cy: number, rx: number, ry = rx, wob = 0.035, n = 10) {
  const pts: Pt[] = [];
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + jit(cx, cy, i) * wob;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return smooth(pts, true);
}

/** The ink for an oval: drawn round once and a little past where it started, as a marker does. */
export function ring(cx: number, cy: number, rx: number, ry = rx, wob = 0.035, n = 10) {
  // The same lumps as blob(), starting somewhere along it.
  const pts: Pt[] = [];
  const s0 = Math.floor(hash(cx, cy) * n);
  for (let i = 0; i <= n + 1; i += 1) {
    const j = (s0 + i) % n;
    const a = ((s0 + i) / n) * Math.PI * 2;
    const k = (1 + jit(cx, cy, j) * wob) * (i > n ? 1.07 : 1);
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return smooth(pts, false);
}

/** An arc of an oval, from angle a to b in degrees (0 is right, 90 is down). */
export function arc(cx: number, cy: number, rx: number, ry: number, a: number, b: number) {
  const steps = Math.max(2, Math.ceil(Math.abs(b - a) / 30));
  const pts: Pt[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = ((a + ((b - a) * i) / steps) * Math.PI) / 180;
    pts.push([cx + Math.cos(t) * rx, cy + Math.sin(t) * ry]);
  }
  return smooth(pts, false);
}

/** Pencil hatching across a box: parallel strokes at 45°, stopping short of the edges. */
export function hatch(x: number, y: number, w: number, h: number, gap = 6, dir: 1 | -1 = 1) {
  let d = "";
  for (let c = gap * 0.6; c < w + h; c += gap) {
    // Points along x + y = c inside the box (mirrored for dir -1).
    const ax0 = Math.min(c, w);
    const ay0 = c - ax0;
    const bx0 = Math.max(0, c - h);
    const by0 = c - bx0;
    if (ay0 > h || by0 < 0) continue;
    const ax = dir === 1 ? x + ax0 : x + w - ax0;
    const bx = dir === 1 ? x + bx0 : x + w - bx0;
    const ay = y + ay0;
    const by = y + by0;
    const trim = 0.12 + hash(c, x) * 0.12;
    const sx = ax + (bx - ax) * trim;
    const sy = ay + (by - ay) * trim;
    const ex = bx - (bx - ax) * trim * 0.8;
    const ey = by - (by - ay) * trim * 0.8;
    if (Math.hypot(ex - sx, ey - sy) > 3) d += `M${f(sx)} ${f(sy)}L${f(ex)} ${f(ey)}`;
  }
  return d;
}

/** Short level strokes: a shadow on the floor, or grain. */
export function dashes(x0: number, x1: number, y: number, rows = 2, gap = 4) {
  let d = "";
  for (let r = 0; r < rows; r += 1) {
    const inset = r * (x1 - x0) * 0.16 + hash(x0, r) * 5;
    d += line(x0 + inset, y + r * gap, x1 - inset * 0.8, y + r * gap, 0.5);
  }
  return d;
}

/** A pointy leaf from its base, `len` long at `deg` (0 is right, -90 is up). */
export function leaf(bx: number, by: number, deg: number, len: number, wid: number) {
  const t = (deg * Math.PI) / 180;
  const ux = Math.cos(t);
  const uy = Math.sin(t);
  const tx = bx + ux * len;
  const ty = by + uy * len;
  const mx = bx + ux * len * 0.45;
  const my = by + uy * len * 0.45;
  return {
    d: `M${f(bx)} ${f(by)}Q${f(mx - uy * wid)} ${f(my + ux * wid)} ${f(tx)} ${f(ty)}Q${f(mx + uy * wid)} ${f(my - ux * wid)} ${f(bx)} ${f(by)}Z`,
    vein: `M${f(bx + ux * 3)} ${f(by + uy * 3)}Q${f(mx + uy * wid * 0.15)} ${f(my - ux * wid * 0.15)} ${f(bx + ux * len * 0.78)} ${f(by + uy * len * 0.78)}`,
  };
}

/** A four-pointed sparkle centred on cx, cy. */
export function sparkle(cx: number, cy: number, r: number) {
  const k = r * 0.22;
  return `M${f(cx)} ${f(cy - r)}Q${f(cx + k)} ${f(cy - k)} ${f(cx + r)} ${f(cy)}Q${f(cx + k)} ${f(cy + k)} ${f(cx)} ${f(cy + r)}Q${f(cx - k)} ${f(cy + k)} ${f(cx - r)} ${f(cy)}Q${f(cx - k)} ${f(cy - k)} ${f(cx)} ${f(cy - r)}Z`;
}

/** A five-pointed doodle star. */
export function star(cx: number, cy: number, r: number) {
  const pts: Pt[] = [];
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const k = (i % 2 ? 0.45 : 1) * (1 + jit(cx, i) * 0.06);
    pts.push([cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k]);
  }
  return poly(pts, true, 0.4);
}

/** A hand-written letter Z, `s` tall, top-left at x, y. */
export const zed = (x: number, y: number, s: number) =>
  poly(
    [
      [x, y],
      [x + s * 0.8, y],
      [x, y + s],
      [x + s * 0.85, y + s],
    ],
    false,
    0.3,
  );

/* ---------- context: ids and how far the marker slips ---------- */

type InkSettings = { id: string; slip: Pt };
const InkContext = createContext<InkSettings>({ id: "ppsc", slip: [2.5, 2] });
export function InkScope({ id, slip, children }: { id: string; slip: Pt; children: ReactNode }) {
  const value = useMemo(() => ({ id, slip }), [id, slip]);
  return <InkContext.Provider value={value}>{children}</InkContext.Provider>;
}
export const useInk = () => useContext(InkContext);

/* ---------- marks ---------- */

/**
 * A filled shape: paper underneath (so it hides what is behind it), the
 * marker fill slipped a little off the line, optional hatching, the ink on top.
 */
export function Shape({ d, ink, fill, hatch: h, slip = true, w, paper = true }: { d: string; ink?: string; fill?: string; hatch?: string; slip?: boolean; w?: number; paper?: boolean }) {
  const { slip: s } = useInk();
  return (
    <>
      {/* A fill that sits right on the line hides what is behind by itself. */}
      {paper && (slip || !fill) && <path d={d} className="ppsc-p" />}
      {fill && <path d={d} fill={fill} transform={slip ? `translate(${s[0]} ${s[1]})` : undefined} />}
      {h && <path d={h} className="ppsc-x" />}
      <path d={ink ?? d} className="ppsc-l" style={w ? { strokeWidth: w } : undefined} />
    </>
  );
}

/** Just ink. */
export function Ink({ d, w, o }: { d: string; w?: number; o?: number }) {
  return <path d={d} className="ppsc-l" style={w || o ? { strokeWidth: w, opacity: o } : undefined} />;
}

/** A thick marker stroke with an ink edge, for arms, legs, handles, cords and loose filament. */
export function Tube({ d, c, w = 5 }: { d: string; c: string; w?: number }) {
  return (
    <>
      <path d={d} className="ppsc-l" style={{ strokeWidth: w + 4.5 }} />
      <path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
    </>
  );
}

/** Pencil hatching or other quiet strokes. */
export function Hatch({ d, colour, w }: { d: string; colour?: string; w?: number }) {
  return <path d={d} className="ppsc-x" style={colour || w ? { stroke: colour, strokeWidth: w, opacity: colour ? 0.8 : undefined } : undefined} />;
}

/** A white shine stroke on glass or plastic. */
export function Glint({ d, w }: { d: string; w?: number }) {
  return <path d={d} className="ppsc-g" style={w ? { strokeWidth: w } : undefined} />;
}

/** Hand lettering on a label. */
export function Words({ x, y, size = 12, rotate = 0, anchor = "middle", children }: { x: number; y: number; size?: number; rotate?: number; anchor?: "start" | "middle" | "end"; children: string }) {
  return (
    <text x={x} y={y} fontSize={size} textAnchor={anchor} className="ppsc-t" transform={rotate ? `rotate(${rotate} ${x} ${y})` : undefined}>
      {children}
    </text>
  );
}

/** Move a drawing to x, y (and turn or scale it). Keep animated groups inside, never on this one. */
export function At({ x, y, s, r, children }: { x: number; y: number; s?: number; r?: number; children: ReactNode }) {
  return <g transform={`translate(${f(x)} ${f(y)})${r ? ` rotate(${r})` : ""}${s ? ` scale(${s})` : ""}`}>{children}</g>;
}

/** Timing for one animated part: how long a cycle takes, a delay, and any other knobs (numbers become px). */
export const T = (seconds: number, delay = 0, more: Record<string, string | number> = {}): CSSProperties =>
  ({ "--t": `${seconds}s`, "--dl": `${delay}s`, ...Object.fromEntries(Object.entries(more).map(([k, v]) => [`--${k}`, typeof v === "number" ? `${v}px` : v])) }) as CSSProperties;

/* ---------- the boiling line ---------- */

/**
 * The boiling-line filter for a drawing. Live drawings use the kit's shared
 * one (ui/wobble), which steps its seed about seven times a second and
 * settles under reduced motion. A still drawing gets its own copy that never
 * moves, so it keeps the same rough line: render the returned `defs` inside
 * the SVG and put `filter` on the line art.
 */
export function useBoil(id: string, live: boolean): { filter: string; defs: ReactNode } {
  useWobble();
  if (live) return { filter: WOBBLE_URL, defs: null };
  return {
    filter: `url(#${id})`,
    defs: (
      <filter id={id} x="-4%" y="-4%" width="108%" height="108%" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency={0.035} numOctaves={2} seed={1} result="noise" />
        <feDisplacementMap in="SourceGraphic" in2="noise" scale={2.6} xChannelSelector="R" yChannelSelector="G" />
      </filter>
    ),
  };
}

/* ---------- the critters who live here (pixel, never boiled) ---------- */

const POSES = { idle: ["idle0", "idle1"], sleep: ["sleep0", "sleep1"], cheer: ["idle0", "cheer"] } as const satisfies Record<string, readonly [FrameName, FrameName]>;

/**
 * Someone's pixel creature, centred on x with its feet on y, `px` units to a
 * pixel. Two frames swap on a CSS clock, so it breathes or snores without any
 * JavaScript ticking.
 */
export function Critter({ seed, x, y, px = 2, pose = "idle", flip, beat = 1.3 }: { seed: string; x: number; y: number; px?: number; pose?: keyof typeof POSES; flip?: boolean; beat?: number }) {
  const { frames, palette } = useMemo(() => {
    const g = genomeOf(seed);
    return { frames: framesOf(g), palette: paletteOf(g) };
  }, [seed]);
  const [a, b] = POSES[pose];
  const size = 24 * px;
  return (
    <g transform={`translate(${f(flip ? x + size / 2 : x - size / 2)} ${f(y - size)}) scale(${flip ? -px : px} ${px})`} shapeRendering="crispEdges">
      <g className="ppsc-fa" style={T(beat)}>
        <SpritePaths grid={frames[a]} palette={palette} />
      </g>
      <g className="ppsc-fb" style={T(beat)}>
        <SpritePaths grid={frames[b]} palette={palette} />
      </g>
    </g>
  );
}

/* ---------- styles and motion ---------- */

export const INK_CSS = `
.ppsc-spot,.ppsc-soft{--sc-ink:var(--color-ink);--sc-paper:var(--color-card);--sc-glint:#fff;--sc-pencil:var(--color-pencil);--sc-drop:var(--color-rule);--sc-pale:color-mix(in srgb,var(--color-rule-2) 70%,var(--color-card))}
.ppsc-soft{--sc-art:.36;--sc-critters:.55;--sc-under:.6}
:root[data-tone="dark"] .ppsc-spot,:root[data-tone="dark"] .ppsc-soft{--sc-pencil:color-mix(in srgb,var(--color-pencil) 30%,var(--color-ground));--sc-drop:color-mix(in srgb,var(--color-pencil) 55%,var(--color-ground));--sc-pale:color-mix(in srgb,var(--color-pencil) 75%,var(--color-ground))}
:root[data-tone="dark"] .ppsc-soft{--sc-paper:var(--color-ground);--sc-art:.42;--sc-critters:.6;--sc-under:.5}
.ppsc-night{--sc-ink:color-mix(in srgb,var(--color-on-night) 88%,var(--color-night));--sc-paper:var(--color-night);--sc-glint:#fff;--sc-pencil:color-mix(in srgb,var(--color-on-night) 25%,var(--color-night));--sc-drop:color-mix(in srgb,var(--color-on-night) 80%,var(--color-night));--sc-pale:color-mix(in srgb,var(--color-on-night) 92%,var(--color-night));--sc-art:.42;--sc-critters:.6;--sc-under:.5}
.ppsc-dark{display:none}
.ppsc-night .ppsc-dark,:root[data-tone="dark"] .ppsc-soft .ppsc-dark{display:inline}
.ppsc-night .ppsc-light,:root[data-tone="dark"] .ppsc-soft .ppsc-light{display:none}
.ppsc-l{fill:none;stroke:var(--sc-ink);stroke-width:2.25;stroke-linecap:round;stroke-linejoin:round}
.ppsc-p{fill:var(--sc-paper)}
.ppsc-x{fill:none;stroke:var(--sc-ink);stroke-width:1.3;stroke-linecap:round;opacity:.45}
.ppsc-g{fill:none;stroke:var(--sc-glint);stroke-width:2.6;stroke-linecap:round}
.ppsc-t{fill:var(--sc-ink);font-family:var(--font-hand),"Shantell Sans Variable","Comic Sans MS",cursive;font-weight:620}
.ppsc-fb,.ppsc-later{opacity:0}
.ppsc-spin,.ppsc-sway,.ppsc-twinkle,.ppsc-grow,.ppsc-pop{transform-box:fill-box;transform-origin:center}
@keyframes ppsc-spin{to{transform:rotate(360deg)}}
@keyframes ppsc-slide{from{transform:translateX(0)}to{transform:translateX(var(--run))}}
@keyframes ppsc-shuttle{0%,100%{transform:translateX(0)}50%{transform:translateX(var(--run))}}
@keyframes ppsc-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(var(--run,-4px))}}
@keyframes ppsc-sway{from{transform:rotate(calc(-1 * var(--a,3deg)))}to{transform:rotate(var(--a,3deg))}}
@keyframes ppsc-pulse{from{opacity:var(--lo,.35)}to{opacity:1}}
@keyframes ppsc-twinkle{0%,100%{transform:scale(.5) rotate(0deg);opacity:.35}50%{transform:scale(1) rotate(25deg);opacity:1}}
@keyframes ppsc-rise{0%{transform:translate(0,0);opacity:0}20%{opacity:1}100%{transform:translate(var(--dx,6px),var(--run,-26px));opacity:0}}
@keyframes ppsc-dash{to{stroke-dashoffset:var(--run)}}
@keyframes ppsc-fa{0%{opacity:1}50%{opacity:0}}
@keyframes ppsc-fb{0%{opacity:0}50%{opacity:1}}
@keyframes ppsc-blink{0%,60%{opacity:1}61%,100%{opacity:.15}}
@keyframes ppsc-grow{0%{transform:scaleY(.12)}85%,100%{transform:scaleY(1)}}
@keyframes ppsc-fly{
  0%{transform:translate(-140px,108px) rotate(10deg)}
  18%{transform:translate(170px,64px) rotate(-8deg)}
  34%{transform:translate(460px,116px) rotate(12deg)}
  50%{transform:translate(750px,70px) rotate(-6deg)}
  68%{transform:translate(1050px,122px) rotate(9deg)}
  84%{transform:translate(1320px,66px) rotate(-7deg)}
  100%{transform:translate(1620px,100px) rotate(6deg)}}
@media (prefers-reduced-motion:no-preference){
  .ppsc-live .ppsc-spin{animation:ppsc-spin var(--t,8s) linear var(--dl,0s) infinite}
  .ppsc-live .ppsc-spin.ppsc-rev{animation-direction:reverse}
  .ppsc-live .ppsc-slide{animation:ppsc-slide var(--t,20s) linear var(--dl,0s) infinite}
  .ppsc-live .ppsc-shuttle{animation:ppsc-shuttle var(--t,3s) ease-in-out var(--dl,0s) infinite}
  .ppsc-live .ppsc-bob{animation:ppsc-bob var(--t,3s) ease-in-out var(--dl,0s) infinite}
  .ppsc-live .ppsc-sway{animation:ppsc-sway var(--t,4s) ease-in-out var(--dl,0s) infinite alternate}
  .ppsc-live .ppsc-pulse{animation:ppsc-pulse var(--t,2.4s) ease-in-out var(--dl,0s) infinite alternate}
  .ppsc-live .ppsc-twinkle{animation:ppsc-twinkle var(--t,3s) ease-in-out var(--dl,0s) infinite}
  .ppsc-live .ppsc-rise{animation:ppsc-rise var(--t,3s) ease-out var(--dl,0s) infinite}
  .ppsc-live .ppsc-dash{animation:ppsc-dash var(--t,1s) linear var(--dl,0s) infinite}
  .ppsc-live .ppsc-fa{animation:ppsc-fa var(--t,1.3s) step-end var(--dl,0s) infinite}
  .ppsc-live .ppsc-fb{animation:ppsc-fb var(--t,1.3s) step-end var(--dl,0s) infinite}
  .ppsc-live .ppsc-blink{animation:ppsc-blink var(--t,2s) step-end var(--dl,0s) infinite}
  .ppsc-live .ppsc-grow{animation:ppsc-grow var(--t,12s) steps(10,end) var(--dl,0s) infinite}
  .ppsc-live .ppsc-fly{animation:ppsc-fly var(--t,34s) ease-in-out var(--dl,0s) infinite}
}`;
