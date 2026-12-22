import type { ReactNode } from "react";

import { At, Critter, Glint, Hatch, Ink, MK, Shape, T, Tube, arc, blob, hash, hatch, line, poly, rbox, smooth, sparkle, zed, type Pt } from "./ink";
import { Spool } from "./objects";

/*
 * Small marker drawings for empty and waiting states, 128 × 96, in full
 * colour, with the floor at y 88.
 */

export const SPOT_W = 128;
export const SPOT_H = 96;
const FLOOR = 88;

export const SPOT_NAMES = ["queue-empty", "no-results", "no-prints", "error", "loading"] as const;
export type SpotName = (typeof SPOT_NAMES)[number];

export type Spot = { art: ReactNode; critters?: ReactNode; css?: string };

const ground = (x0 = 4, x1 = SPOT_W - 4) => <Ink d={line(x0, FLOOR, x1, FLOOR, 0.4)} w={2} />;

/* ---------- loading: a doodle printer drawing layers one by one ---------- */

const LAYERS = [MK.pink, MK.orange, MK.yellow, MK.mint, MK.sky, MK.violet];
const LAYER_H = 5;
/** Seconds per layer, and the pause once the print is done. */
const PASS = 0.8;
const HOLD = 1.4;
const CYCLE = LAYERS.length * PASS + HOLD;
const pc = (s: number) => `${((s / CYCLE) * 100).toFixed(2)}%`;
const PRINT = { x: 32, w: 36, base: 76 } as const;
/** Layers drawn when nothing moves. */
const STILL_LAYERS = 4;

const LOADING_CSS = (() => {
  const n = LAYERS.length;
  const done = n * PASS;
  let x = "";
  let y = "";
  for (let i = 0; i <= n; i += 1) {
    x += `${pc(i * PASS)}{transform:translateX(${i % 2 ? PRINT.w : 0}px)}`;
    if (i < n) y += `${pc(i * PASS)}{transform:translateY(${-i * LAYER_H}px)}${pc((i + 1) * PASS - 0.01)}{transform:translateY(${-i * LAYER_H}px)}`;
  }
  y += `${pc(done + 0.3)}{transform:translateY(${-(n + 1) * LAYER_H}px)}${pc(CYCLE - 0.3)}{transform:translateY(${-(n + 1) * LAYER_H}px)}100%{transform:translateY(0)}`;
  x += `100%{transform:translateX(0)}`;
  let layers = "";
  for (let i = 0; i < n; i += 1)
    layers += `@keyframes ppsl-l${i}{0%,${pc(i * PASS)}{transform:scaleX(0);opacity:1}${pc((i + 1) * PASS)}{transform:scaleX(1);opacity:1}${pc(CYCLE - 0.25)}{transform:scaleX(1);opacity:1}100%{transform:scaleX(1);opacity:0}}
      .ppsc-live .ppsl-l${i}{animation:ppsl-l${i} ${CYCLE}s linear infinite}`;
  return `
.ppsl-layer,.ppsl-pop{transform-box:fill-box}
.ppsl-pop{transform-origin:center;opacity:0}
@keyframes ppsl-x{${x}}
@keyframes ppsl-y{${y}}
@keyframes ppsl-pop{0%,${pc(done + 0.1)}{transform:scale(0) rotate(0deg);opacity:0}${pc(done + 0.5)}{transform:scale(1.15) rotate(30deg);opacity:1}${pc(CYCLE - 0.4)}{transform:scale(1) rotate(45deg);opacity:1}${pc(CYCLE - 0.1)},100%{transform:scale(0) rotate(60deg);opacity:0}}
@media (prefers-reduced-motion:no-preference){
  .ppsc-live .ppsl-x{animation:ppsl-x ${CYCLE}s ease-in-out infinite}
  .ppsc-live .ppsl-y{animation:ppsl-y ${CYCLE}s linear infinite}
  .ppsc-live .ppsl-pop{animation:ppsl-pop ${CYCLE}s ease-out infinite}
  ${layers}
}`;
})();

function loading(): Spot {
  const n = LAYERS.length;
  // The nozzle's tip sits on top of the first layer; the gantry rises a layer at a time.
  const tip = PRINT.base - LAYER_H;
  const gantry = tip - 12;
  return {
    css: LOADING_CSS,
    art: (
      <>
        {ground()}
        {/* frame */}
        <Tube d={line(16, 80, 16, 10, 0.2) + line(84, 80, 84, 10, 0.2)} c={MK.drop} w={4} />
        <Shape d={rbox(10, 5, 80, 8, 3)} fill={MK.yellow} />
        <Shape d={rbox(6, 78, 88, 10, 3)} fill={MK.sky} hatch={hatch(66, 80, 24, 6, 4)} />
        <Shape d={rbox(13, 81, 14, 5, 1)} fill={MK.pencil} slip={false} w={1.4} />
        {/* the print, a layer at a time */}
        {LAYERS.map((c, i) => (
          <g key={i} className={`ppsl-layer ppsl-l${i}${i >= STILL_LAYERS ? " ppsc-later" : ""}`} style={{ transformOrigin: i % 2 ? "100% 50%" : "0% 50%" }}>
            <Shape d={rbox(PRINT.x, PRINT.base - (i + 1) * LAYER_H, PRINT.w, LAYER_H, 1.5, 0.2)} fill={c} slip={false} w={1.6} />
          </g>
        ))}
        <Shape d={rbox(24, PRINT.base, 52, 4, 1)} fill={MK.pencil} slip={false} w={1.6} />
        {/* gantry and head */}
        <g className="ppsl-y" style={{ transform: `translateY(${-(STILL_LAYERS - 1) * LAYER_H}px)` }}>
          <Shape d={rbox(12, gantry - 3, 76, 6, 2)} fill={MK.drop} w={1.8} />
          <g className="ppsl-x" style={{ transform: `translateX(${PRINT.w / 2}px)` }}>
            <At x={PRINT.x} y={gantry}>
              <Shape d={poly([[-3, 6], [3, 6], [1.5, 12], [-1.5, 12]], true, 0.1)} fill={MK.orange} slip={false} w={1.5} />
              <Shape d={rbox(-9, -8, 18, 15, 3)} fill={MK.pink} />
              <circle cx={0} cy={12.5} r={2.4} fill={MK.yellow} className="ppsc-pulse" style={T(0.5, 0, { lo: "0.3" })} />
            </At>
          </g>
        </g>
        <g className="ppsl-pop">
          <Shape d={sparkle(PRINT.x + PRINT.w + 6, PRINT.base - n * LAYER_H - 10, 8)} fill={MK.yellow} slip={false} w={1.6} />
        </g>
      </>
    ),
    critters: <Critter seed="scene-13" x={111} y={FLOOR} px={1.5} flip beat={0.8} />,
  };
}

/* ---------- queue-empty: a printer asleep by an empty belt ---------- */

/** A scribbly tumbleweed, centred on cx, cy. */
function tumbleweed(cx: number, cy: number, r: number) {
  const pts: Pt[] = [];
  for (let i = 0; i < 16; i += 1) {
    const a = i * 2.45;
    const k = 0.45 + hash(i, r) * 0.55;
    pts.push([cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k]);
  }
  return smooth(pts, false);
}

const QUEUE_EMPTY_CSS = `
@keyframes ppsl-roll{0%{transform:translateX(0);opacity:0}12%{opacity:1}80%{opacity:1}100%{transform:translateX(46px);opacity:0}}
@media (prefers-reduced-motion:no-preference){.ppsc-live .ppsl-roll{animation:ppsl-roll 5.5s linear infinite}}`;

function queueEmpty(): Spot {
  return {
    css: QUEUE_EMPTY_CSS,
    art: (
      <>
        {ground()}
        {/* the printer, fast asleep */}
        <Shape d={rbox(14, FLOOR - 4, 14, 4, 1)} fill={MK.pencil} slip={false} w={1.6} />
        <Shape d={rbox(44, FLOOR - 4, 14, 4, 1)} fill={MK.pencil} slip={false} w={1.6} />
        <Shape d={rbox(10, 22, 52, 15, 3)} fill={MK.drop} />
        <Shape d={rbox(6, 34, 60, FLOOR - 37, 6)} fill={MK.yellow} hatch={hatch(54, 38, 9, 44, 5)} />
        <Shape d={rbox(14, 44, 44, 34, 4)} fill={MK.sky} slip={false} />
        <Ink d={arc(27, 56, 5, 4, 20, 160) + arc(45, 56, 5, 4, 20, 160)} w={2} />
        <Shape d={blob(36, 68, 3, 2.4)} fill={MK.pink} slip={false} w={1.6} />
        <Glint d={line(18, 66, 24, 50)} w={2} />
        {[0, 1, 2].map((i) => (
          <g key={i} className="ppsc-rise" style={T(3.3, i * 1.1, { run: -18, dx: 10 })}>
            <Ink d={zed(56 + i * 4, 16 - i * 4, 6 + i * 2)} w={1.8} />
          </g>
        ))}
        {/* the belt, with nothing on it */}
        <Ink d={line(80, 76, 76, FLOOR) + line(112, 76, 116, FLOOR)} w={2.4} />
        <Shape d={rbox(70, 66, 54, 12, 6)} fill={MK.sky} />
        {[78, 97, 116].map((rx) => (
          <Shape key={rx} d={blob(rx, 72, 3.2, 3.2)} fill={MK.yellow} slip={false} w={1.4} />
        ))}
        <g className="ppsl-roll">
          <g className="ppsc-spin" style={T(1.4)}>
            <path d={tumbleweed(76, 60, 6)} className="ppsc-l" style={{ strokeWidth: 1.4 }} />
          </g>
        </g>
      </>
    ),
  };
}

/* ---------- no-results: a magnifying glass over an empty bin ---------- */

const NO_RESULTS_CSS = `
@keyframes ppsl-search{0%,100%{transform:translate(0,0) rotate(0deg)}25%{transform:translate(-14px,6px) rotate(-6deg)}50%{transform:translate(-28px,1px) rotate(2deg)}75%{transform:translate(-12px,-4px) rotate(5deg)}}
@media (prefers-reduced-motion:no-preference){.ppsc-live .ppsl-search{animation:ppsl-search 4.4s ease-in-out infinite}}`;

function noResults(): Spot {
  return {
    css: NO_RESULTS_CSS,
    art: (
      <>
        {ground()}
        <path d={poly([[14, 42], [70, 42], [74, 48], [10, 48]], true, 0.3)} className="ppsc-l" style={{ fill: MK.pencil, strokeWidth: 1.6 }} />
        <Shape d={poly([[10, 48], [74, 48], [69, FLOOR], [15, FLOOR]])} fill={MK.sky} hatch={hatch(54, 52, 13, 32, 5)} />
        <Shape d={rbox(26, 58, 32, 16, 2)} slip={false} w={1.6} />
        <Hatch d={line(31, 66, 53, 66, 0.3)} w={1.6} />
        <g className="ppsl-search">
          <Tube d={line(103, 50, 117, 66, 0.2)} c={MK.pink} w={5.5} />
          <Shape d={blob(90, 36, 18, 18)} fill={MK.yellow} slip={false} />
          <Shape d={blob(90, 36, 13.5, 13.5)} />
          <path d={blob(90, 36, 13.5, 13.5)} fill={MK.sky} opacity={0.35} />
          <Ink d={arc(90, 31, 5, 5, 190, 400) + line(91, 36, 90.5, 39.5, 0)} w={2.2} />
          <path d="M90.4 44.3h.01" className="ppsc-l" style={{ strokeWidth: 3 }} />
          <Glint d={arc(90, 36, 9.5, 9.5, 200, 250)} w={2} />
        </g>
      </>
    ),
  };
}

/* ---------- no-prints: a fresh spool and a clean plate, a print sketched in ---------- */

function noPrints(): Spot {
  const [cx, cy, s] = [86, 75, 12.5];
  const k = s * 0.87;
  const cube = poly([[cx, cy], [cx + k, cy - s * 0.5], [cx + k, cy - s * 1.5], [cx, cy - s * 2], [cx - k, cy - s * 1.5], [cx - k, cy - s * 0.5]], true, 0.2);
  const inner = line(cx - k, cy - s * 1.5, cx, cy - s, 0) + line(cx, cy - s, cx + k, cy - s * 1.5, 0) + line(cx, cy - s, cx, cy, 0);
  return {
    art: (
      <>
        {ground()}
        <Shape d={poly([[42, 80], [126, 80], [126, 85], [42, 85]], true, 0.2)} fill={MK.pencil} slip={false} w={1.6} />
        <Shape d={poly([[42, 80], [126, 80], [118, 64], [52, 64]])} fill={MK.drop} hatch={line(64, 72, 106, 72, 0.2)} />
        <path d={cube + inner} className="ppsc-l ppsc-dash" style={{ strokeDasharray: "4 4", strokeWidth: 1.8, ...T(0.9, 0, { run: -8 }) }} />
        <Spool x={24} y={FLOOR - 22} r={21} c={MK.yellow} tail />
        <g className="ppsc-bob" style={T(1.6, 0, { run: -3 })}>
          <Tube d={line(96, 44, 117, 18, 0.1)} c={MK.yellow} w={5} />
          <Shape d={poly([[93, 47], [97.5, 40.5], [100, 43.5]], true, 0.1)} fill={MK.drop} slip={false} w={1.6} />
          <Shape d={rbox(113, 12, 7, 7, 2)} fill={MK.pink} slip={false} w={1.4} />
        </g>
        <g className="ppsc-twinkle" style={T(2.6)}>
          <Shape d={sparkle(62, 24, 7)} fill={MK.yellow} slip={false} w={1.6} />
        </g>
        <g className="ppsc-twinkle" style={T(2.6, 1.3)}>
          <Shape d={sparkle(44, 40, 4.5)} fill={MK.pink} slip={false} w={1.4} />
        </g>
      </>
    ),
  };
}

/* ---------- error: the spool came off in a tangle ---------- */

/** The spaghetti: loops of filament piling up from (x0, y0) to (x1, y1). */
function spaghetti(x0: number, y0: number, x1: number, y1: number) {
  const pts: Pt[] = [];
  const loops = 9;
  const steps = loops * 5;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const a = t * loops * Math.PI * 2 + Math.sin(t * 9) * 1.2;
    const r = 3 + hash(i, 4) * 7;
    pts.push([x0 + (x1 - x0) * t + Math.cos(a) * r * 1.3, y0 + (y1 - y0) * t + Math.sin(a) * r * 0.8 + Math.sin(t * 13) * 3]);
  }
  return smooth(pts, false);
}

function error(): Spot {
  return {
    art: (
      <>
        {ground()}
        <Tube d={spaghetti(32, 64, 86, 78)} c={MK.pink} w={2.2} />
        <Spool x={28} y={52} r={20} c={MK.pink} />
        <Ink d={line(18, 70, 14, FLOOR) + line(38, 70, 42, FLOOR)} w={2.4} />
        <g className="ppsc-blink" style={T(1.1)}>
          <Ink d={poly([[60, 50], [64, 46], [62, 44], [67, 40]], false, 0)} w={1.8} />
        </g>
        <g className="ppsc-blink" style={T(1.1, 0.55)}>
          <Ink d={poly([[78, 56], [83, 54], [81, 51], [86, 49]], false, 0)} w={1.8} />
        </g>
        <g className="ppsc-sway" style={{ ...T(1.8, 0, { a: "7deg" }), transformOrigin: "50% 100%" }}>
          <Ink d={line(108, FLOOR, 108, 48, 0.2)} w={3} />
          <Shape d={poly([[108, 14], [126, 46], [90, 46]], true, 0.4)} fill={MK.yellow} />
          <Ink d={line(108, 25, 108, 35, 0.1)} w={2.8} />
          <path d="M108 40.5h.01" className="ppsc-l" style={{ strokeWidth: 3.4 }} />
        </g>
      </>
    ),
  };
}

const BUILD: Record<SpotName, () => Spot> = {
  "queue-empty": queueEmpty,
  "no-results": noResults,
  "no-prints": noPrints,
  error,
  loading,
};

export function spotOf(name: SpotName): Spot {
  return BUILD[name]();
}
