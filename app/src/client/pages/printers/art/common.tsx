import { Glint, Hatch, Ink, MK, Shape, Tube, blob, line, poly, rbox, smooth, zed, type Pt } from "@client/ui/scene/ink";

import type { Doing } from "../words";
import type { Ctx } from "./types";

/*
 * What every printer drawing shares: the canvas, the lamps, the print, the
 * Zs, the cable, and the little CSS that runs the head and the bed.
 */

export const W = 336;
export const H = 260;
export const CX = W / 2;
/** Where the feet stand: a hair past the bottom, onto the floor line drawn under the canvas. */
export const FLOOR = H + 1;

/** From the rail's line down to the nozzle's tip. */
export const TIP = 24;

/** Rubber feet: always the darkest thing on the machine. */
export const FEET = "color-mix(in srgb, var(--sc-pencil) 50%, black)";
/** A screen, off or on: always the darkest dark. */
export const SCREEN = "#2a2648";
/** A lamp that is off. */
export const DIM = "color-mix(in srgb, var(--color-faint) 60%, var(--color-rule))";
export const LAMP: Record<Doing, string> = {
  printing: MK.orange,
  paused: MK.violet,
  trouble: MK.oops,
  idle: MK.mint,
  finished: MK.mint,
  connecting: MK.sky,
  asleep: DIM,
  unknown: DIM,
};

/** Glass behind a door: warm while the light is on. */
export const glassOf = (ctx: Ctx) => (ctx.lit ? "var(--color-flame-wash)" : "var(--color-rule)");

/** The head runs this far either side of the print. */
export const RUN = 22;

export const CSS = `
.ppa-spin{transform-box:view-box}
@keyframes ppa-head{from{transform:translateX(-${RUN}px)}to{transform:translateX(${RUN}px)}}
@keyframes ppa-blink{from{opacity:1}to{opacity:.22}}
@keyframes ppa-breathe{from{opacity:.7}to{opacity:1}}
@keyframes ppa-spin{to{transform:rotate(360deg)}}
@keyframes ppa-z{0%{opacity:0;transform:translate(-3px,6px)}25%,70%{opacity:1}100%{opacity:0;transform:translate(4px,-8px)}}
@media (prefers-reduced-motion:no-preference){
  .ppa-head{animation:ppa-head 1.5s cubic-bezier(.45,0,.55,1) infinite alternate}
  .ppa-blink{animation:ppa-blink .95s ease-in-out infinite alternate}
  .ppa-glow{animation:ppa-blink .5s ease-in-out infinite alternate}
  .ppa-breathe{animation:ppa-breathe 2.8s ease-in-out infinite alternate}
  .ppa-z{animation:ppa-z 3.3s ease-in-out infinite both}
  .ppa-spin{animation:ppa-spin 7s linear infinite}
  .ppa-bed{transition:transform .9s cubic-bezier(.33,1,.68,1)}
  .ppa-park{transition:transform .8s cubic-bezier(.65,0,.35,1)}
}`;

export const isHex = (c: string | null | undefined): c is string => Boolean(c && /^#[0-9a-f]{6}$/i.test(c));

/** Where a bed that sinks stands: its top at the nozzle while it prints, low otherwise. */
export const sinking = (ctx: Ctx, tip: number, rest: number) => (ctx.busy || ctx.done ? tip + ctx.shown : rest);

/* ---------- the print: a little boat, everyone's first ---------- */

const BOAT_S = 24;
/** Keel to the top of the funnel. */
export const BOAT_H = BOAT_S * 1.85;

/** The boat with its keel on y 0, centred on cx, with its layer lines showing. */
export function Boat({ cx, c }: { cx: number; c: string }) {
  const s = BOAT_S;
  const deck = s * 0.68;
  let hull = "";
  for (let y = -4.5; y > -deck + 3; y -= 4.5) {
    const t = -y / deck;
    hull += line(cx - s * (0.95 + 0.3 * t) + 4, y, cx + s * (0.95 + 0.4 * t) - 4, y, 0.15);
  }
  let cabin = "";
  for (let y = -s * 0.72 - 4.5; y > -s * 1.4 + 3; y -= 4.5) cabin += line(cx - s * 0.55 + 3, y, cx + s * 0.45 - 3, y, 0.15);
  return (
    <>
      <Shape d={rbox(cx + s * 0.12, -BOAT_H, s * 0.3, s * 0.55, 2)} fill={c} />
      <Shape d={rbox(cx - s * 0.55, -s * 1.4, s * 1.0, s * 0.8, 3)} fill={c} hatch={cabin} />
      <Shape d={blob(cx - s * 0.17, -s * 1.04, s * 0.16, s * 0.16)} w={1.5} />
      <Shape
        d={poly([
          [cx - s * 1.25, -s * 0.65],
          [cx + s * 1.35, -s * 0.72],
          [cx + s * 0.95, 0],
          [cx - s * 0.95, 0],
        ])}
        fill={c}
        hatch={hull}
      />
    </>
  );
}

/* ---------- small pieces the bases share ---------- */

/** Three Zs drifting up to the right from x, y, each fading in and away in turn. Spread out, they still read as asleep when nothing moves. */
export function Zzz({ x, y }: { x: number; y: number }) {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <g key={i} className="ppa-z" style={{ animationDelay: `${i * 1.1 - 3.3}s` }}>
          <Ink d={zed(x + i * 11, y - 8 - i * 13, 8 + i * 3)} w={2.1} />
        </g>
      ))}
    </>
  );
}

/** The status lamp: blinks while printing or connecting, a soft halo when on. */
export function Lamp({ ctx, x, y, r = 6.5 }: { ctx: Ctx; x: number; y: number; r?: number }) {
  const lamp = LAMP[ctx.doing];
  return (
    <g className={ctx.printing || ctx.doing === "connecting" ? "ppa-blink" : undefined}>
      {lamp !== DIM && <circle cx={x} cy={y} r={r * 1.85} fill={lamp} opacity={0.3} />}
      <Shape d={blob(x, y, r, r)} fill={lamp} slip={false} w={1.8} />
    </g>
  );
}

/** A screen with two lines of writing when it is on. */
export function Screen({ ctx, x, y, w, h }: { ctx: Ctx; x: number; y: number; w: number; h: number }) {
  const ink = ctx.doing === "trouble" ? MK.pink : MK.mint;
  const a = h * 0.35;
  const b = h * 0.68;
  return (
    <>
      <Shape d={rbox(x, y, w, h, Math.min(4, h / 4))} fill={SCREEN} slip={false} />
      {ctx.lit && (
        <path
          d={line(x + w * 0.14, y + a, x + w * 0.62, y + a, 0.2) + line(x + w * 0.14, y + b, x + w * 0.38, y + b, 0.2)}
          fill="none"
          stroke={ink}
          strokeWidth={h > 16 ? 2.6 : 2}
          strokeLinecap="round"
        />
      )}
    </>
  );
}

/** Two rubber feet under a body from x0 to x1 whose bottom is at y1. */
export function Feet({ x0, x1, y1, inset = 14, w = 30 }: { x0: number; x1: number; y1: number; inset?: number; w?: number }) {
  return (
    <>
      <Shape d={rbox(x0 + inset, y1 - 3, w, FLOOR - y1 + 3, 2)} fill={FEET} slip={false} />
      <Shape d={rbox(x1 - inset - w, y1 - 3, w, FLOOR - y1 + 3, 2)} fill={FEET} slip={false} />
    </>
  );
}

/** The chamber light: a warm glow from the top of the window, breathing while it prints. */
export function ChamberLight({ ctx, x, y, w, h }: { ctx: Ctx; x: number; y: number; w: number; h: number }) {
  if (!ctx.lit) return null;
  return <ellipse cx={x + w / 2} cy={y} rx={w * 0.62} ry={h * 0.95} fill={`url(#${ctx.id}-light)`} className={ctx.printing ? "ppa-breathe" : undefined} />;
}

/** The usual two strokes of shine across a window's top left corner. */
export function WindowGlint({ ctx, x, y }: { ctx: Ctx; x: number; y: number }) {
  return (
    <g opacity={ctx.lit ? 0.95 : 0.7}>
      <Glint d={line(x + 11, y + 52, x + 38, y + 15) + line(x + 13, y + 72, x + 25, y + 56)} />
    </g>
  );
}

/** A length of aluminium extrusion: a dark bar with its slot down the middle. */
export function Extrusion({ x, y, w, h, fill = MK.pencil }: { x: number; y: number; w: number; h: number; fill?: string }) {
  const across = w > h;
  const slot = across ? line(x + 4, y + h / 2, x + w - 4, y + h / 2, 0.1) : line(x + w / 2, y + 4, x + w / 2, y + h - 4, 0.1);
  return (
    <>
      <Shape d={rbox(x, y, w, h, 1.5, 0.4)} fill={fill} slip={false} w={1.8} />
      <Hatch d={slot} colour="#0d0b1f" w={1.4} />
    </>
  );
}

/** Not set up: its network cable lies unplugged on the bench, falling to the right (dir 1) or the left. */
export function Unplugged({ at: [x, y], dir }: { at: Pt; dir: 1 | -1 }) {
  const X = (dx: number) => x + dx * dir;
  const plug = dir === 1 ? X(24) : X(24) - 13;
  const prong = dir === 1 ? X(36.5) : plug - 0.5;
  return (
    <>
      <Tube
        d={smooth([
          [x, y],
          [X(11), y + 3],
          [X(15), y + 18],
          [X(10), FLOOR - 9],
          [X(16), FLOOR - 3],
          [X(24), FLOOR - 3.5],
        ])}
        c={MK.sky}
        w={3}
      />
      <Shape d={rbox(plug, FLOOR - 10, 13, 9, 2)} fill="var(--color-link-wash)" slip={false} w={1.7} />
      <Ink d={line(plug + (dir === 1 ? 4 : 3), FLOOR - 11.5, plug + (dir === 1 ? 10 : 9), FLOOR - 11.5, 0)} w={1.6} />
      <path
        d={[0, 1, 2].map((i) => line(prong, FLOOR - 7.5 + i * 2.4, prong + 2.5 * dir, FLOOR - 7.5 + i * 2.4, 0)).join("")}
        fill="none"
        stroke={MK.yellow}
        strokeWidth={1.3}
        strokeLinecap="round"
      />
    </>
  );
}
