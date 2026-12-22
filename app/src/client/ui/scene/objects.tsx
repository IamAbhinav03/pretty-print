import type { CSSProperties, ReactNode } from "react";

import { At, Glint, Hatch, Ink, MARKERS, MK, Shape, T, Tube, Words, arc, blob, dashes, hash, hatch, jit, leaf, line, poly, rbox, ring, smooth, sparkle, star, useInk, zed, type Pt } from "./ink";

/*
 * The makerspace, in marker. Each object draws itself around a local origin
 * (noted on each) so the scenes can stand it on the floor or a bench. Small
 * living parts carry the motion classes from ink.tsx and only move inside a
 * live drawing.
 */

/** The sky through a window at night: a step lighter than the page, tinted violet. */
const NIGHT_SKY = "color-mix(in srgb, var(--color-marker-violet) 30%, var(--sc-paper))";
/** The window bars at night: just off the page. */
const NIGHT_BARS = "color-mix(in srgb, var(--color-marker-violet) 12%, var(--sc-paper))";
const rad = (deg: number) => (deg * Math.PI) / 180;
const origin = (o: string, style: CSSProperties = {}): CSSProperties => ({ ...style, transformOrigin: o });

/* ---------- the room ---------- */

/** The floor line, lifted now and then like a marker running along a ruler. */
export function Floor({ w, y }: { w: number; y: number }) {
  let d = "";
  let specks = "";
  for (let x = -20; x < w + 20; ) {
    const len = 140 + hash(x, 1) * 280;
    const end = Math.min(x + len, w + 20);
    d += line(x, y + jit(x) * 0.8, end, y + jit(end) * 0.8, 0.5);
    specks += line(x + len * 0.3, y + 7, x + len * 0.3 + 16, y + 7, 0.3) + line(x + len * 0.7, y + 5, x + len * 0.7 + 9, y + 5, 0.3);
    x = end + 10 + hash(x, 2) * 16;
  }
  return (
    <>
      <Ink d={d} />
      <Hatch d={specks} />
    </>
  );
}

/** The floor running on past the drawing, for wide screens: plain ink, no boil, so it costs nothing. */
export function FarFloor({ w, y }: { w: number; y: number }) {
  let d = "";
  for (const [from, to] of [
    [-700, -14],
    [w + 14, w + 700],
  ] as const)
    for (let x = from; x < to; ) {
      const end = Math.min(x + 160 + hash(x, 3) * 240, to);
      d += line(x, y, end, y, 0.4);
      x = end + 12 + hash(x, 4) * 14;
    }
  return <Ink d={d} />;
}

/** A shadow scribbled under something standing on the floor. */
export const Shadow = ({ x0, x1, y }: { x0: number; x1: number; y: number }) => <Hatch d={dashes(x0, x1, y + 3, 2, 3.5)} />;

/**
 * A window on the wall. x, y: top-left. By day a cloud drifts past; by night
 * the moon is out. night "dark": night only when the drawing is dark (a night
 * tone, or a soft one on a dark theme), day otherwise.
 */
export function Window({ x, y, w = 160, h = 130, night }: { x: number; y: number; w?: number; h?: number; night?: boolean | "dark" }) {
  if (night === "dark")
    return (
      <>
        <g className="ppsc-light">
          <Window x={x} y={y} w={w} h={h} />
        </g>
        <g className="ppsc-dark">
          <Window x={x} y={y} w={w} h={h} night />
        </g>
      </>
    );
  const { id } = useInk();
  const clip = `${id}-win-${x}${night ? "n" : ""}`;
  const g = { x: 11, y: 11, w: w - 22, h: h - 22 };
  return (
    <At x={x} y={y}>
      <Shape d={rbox(0, 0, w, h, 6)} />
      <Shape d={rbox(g.x, g.y, g.w, g.h, 3)} fill={night ? NIGHT_SKY : MK.sky} slip={false} />
      <clipPath id={clip}>
        <rect x={g.x + 1} y={g.y + 1} width={g.w - 2} height={g.h - 2} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        {night ? (
          <>
            <Shape d={blob(g.x + g.w * 0.68, g.y + 30, 16, 16)} fill={MK.yellow} slip={false} />
            <path d={blob(g.x + g.w * 0.68 + 9, g.y + 25, 14, 14)} fill={NIGHT_SKY} />
            {[
              [g.x + 22, g.y + 22, 6, 0],
              [g.x + 40, g.y + g.h - 26, 4.5, 1.1],
              [g.x + g.w - 20, g.y + g.h - 18, 5, 2.2],
            ].map(([sx, sy, r, dl]) => (
              <g key={sx} className="ppsc-twinkle" style={T(3.2, dl)}>
                <Shape d={sparkle(sx!, sy!, r!)} fill={MK.yellow} slip={false} w={1.6} />
              </g>
            ))}
          </>
        ) : (
          <g className="ppsc-slide" style={T(38, -12, { run: g.w + 90 })}>
            <Shape d={cloud(g.x - 40, g.y + 32, 1)} slip={false} />
            <Shape d={cloud(g.x - 92, g.y + g.h - 30, 0.7)} slip={false} />
          </g>
        )}
      </g>
      <Tube d={line(w / 2, g.y, w / 2, g.y + g.h, 0.3) + line(g.x, g.y + g.h / 2, g.x + g.w, g.y + g.h / 2, 0.3)} c={night ? NIGHT_BARS : "var(--sc-paper)"} w={3} />
      <Glint d={line(g.x + 10, g.y + 34, g.x + 30, g.y + 12) + line(g.x + 12, g.y + 50, g.x + 22, g.y + 40)} />
      <Shape d={rbox(-10, h - 3, w + 20, 11, 3)} fill={MK.yellow} />
    </At>
  );
}

/** A little cloud, centred on cx, cy. */
function cloud(cx: number, cy: number, s: number) {
  const pts: Pt[] = [
    [-28, 8],
    [-30, -2],
    [-18, -10],
    [-8, -20],
    [8, -19],
    [15, -10],
    [26, -11],
    [32, 0],
    [24, 9],
  ];
  return smooth(
    pts.map(([px, py]) => [cx + px * s, cy + py * s] as Pt),
    true,
  );
}

/** A pegboard with tools on hooks. x, y: top-left, 250 × 124. The wrench swings a little. */
export function Pegboard({ x, y }: { x: number; y: number }) {
  let holes = "";
  for (let r = 0; r < 6; r += 1) for (let c = 0; c < 13; c += 1) holes += `M${10 + c * 19} ${12 + r * 20}h.01`;
  return (
    <At x={x} y={y}>
      <Shape d={rbox(0, 0, 250, 124, 8)} fill={MK.drop} />
      <path d={holes} className="ppsc-x" style={{ strokeWidth: 3.2, opacity: 0.32 }} />
      {/* wrench */}
      <g className="ppsc-sway" style={origin("50% 0%", T(4.6, 0, { a: "4deg" }))}>
        <Shape d={rbox(36, 26, 9, 62, 3)} fill={MK.pink} />
        <Shape d={blob(40.5, 24, 8, 8)} fill={MK.pink} />
        <Shape d={blob(40.5, 96, 12, 11)} fill={MK.pink} />
        <Shape d={rbox(36.5, 95, 8, 16, 2)} slip={false} />
        <Ink d={ring(40.5, 24, 3, 3)} w={1.6} />
      </g>
      {/* screwdriver */}
      <Ink d={line(84, 54, 84, 104)} w={3.4} />
      <Shape d={rbox(76, 14, 16, 42, 6)} fill={MK.blue} hatch={line(80, 22, 80, 48) + line(88, 22, 88, 48)} />
      {/* pliers */}
      <Tube d={smooth([[126, 54], [121, 78], [115, 106]])} c={MK.orange} w={5} />
      <Tube d={smooth([[131, 54], [137, 80], [143, 106]])} c={MK.orange} w={5} />
      <Ink d={line(127, 52, 124, 24) + line(130, 52, 133, 24)} w={3.2} />
      <Shape d={blob(128.5, 52, 4.5, 4.5)} fill={MK.yellow} />
      {/* scissors */}
      <Ink d={line(170, 88, 182, 22) + line(184, 88, 172, 22)} w={3} />
      <Shape d={blob(166, 96, 8, 8)} fill={MK.mint} />
      <Shape d={blob(188, 96, 8, 8)} fill={MK.mint} />
      <Shape d={blob(166, 96, 3.5, 3.5)} slip={false} />
      <Shape d={blob(188, 96, 3.5, 3.5)} slip={false} />
      {/* ruler */}
      <Shape d={rbox(207, 12, 13, 100, 2)} fill={MK.yellow} />
      <Hatch d={Array.from({ length: 11 }, (_, i) => line(207, 18 + i * 9, 207 + (i % 2 ? 4 : 7), 18 + i * 9, 0)).join("")} w={1.2} />
      {/* tape */}
      <Shape d={blob(236, 34, 9, 9)} fill={MK.violet} />
      <Shape d={blob(236, 34, 4.5, 4.5)} slip={false} />
    </At>
  );
}

/** A wall clock with alarm bells; its hands go round. Centred on cx, cy. */
export function Clock({ cx, cy, r = 34 }: { cx: number; cy: number; r?: number }) {
  let ticks = "";
  for (let i = 0; i < 12; i += 1) {
    const a = rad(i * 30);
    const k = i % 3 === 0 ? 0.62 : 0.7;
    ticks += line(cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k, cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78, 0);
  }
  return (
    <>
      <Shape d={blob(cx - r * 0.72, cy - r * 0.86, r * 0.32, r * 0.24)} fill={MK.yellow} />
      <Shape d={blob(cx + r * 0.72, cy - r * 0.86, r * 0.32, r * 0.24)} fill={MK.yellow} />
      <Ink d={line(cx - r * 0.5, cy + r * 0.85, cx - r * 0.7, cy + r * 1.12) + line(cx + r * 0.5, cy + r * 0.85, cx + r * 0.7, cy + r * 1.12)} w={3} />
      <Shape d={blob(cx, cy, r, r)} ink={ring(cx, cy, r, r)} fill={MK.pink} />
      <Shape d={blob(cx, cy, r * 0.84, r * 0.84)} />
      <Hatch d={ticks} w={2} />
      <g className="ppsc-spin" style={T(720)}>
        <circle cx={cx} cy={cy} r={r * 0.5} fill="none" />
        <Ink d={line(cx, cy, cx + r * 0.38, cy - r * 0.2, 0)} w={3.2} />
      </g>
      <g className="ppsc-spin" style={T(60)}>
        <circle cx={cx} cy={cy} r={r * 0.66} fill="none" />
        <Ink d={line(cx, cy, cx - r * 0.08, cy - r * 0.62, 0)} w={2.2} />
      </g>
      <Shape d={blob(cx, cy, 3, 3)} fill="var(--sc-ink)" slip={false} />
    </>
  );
}

/** Fairy lights strung from a to b, sagging in the middle; each bulb glows in turn. */
export function StringLights({ ax, ay, bx, by, sag = 40, bulbs = 12, glow }: { ax: number; ay: number; bx: number; by: number; sag?: number; bulbs?: number; glow?: boolean }) {
  const at = (t: number): Pt => [ax + (bx - ax) * t, ay + (by - ay) * t + sag * 4 * t * (1 - t)];
  const wire = smooth(Array.from({ length: 9 }, (_, i) => at(i / 8)));
  const spots = Array.from({ length: bulbs }, (_, i) => at((i + 0.5) / bulbs));
  return (
    <>
      <Ink d={wire} w={1.6} />
      {spots.map(([px, py], i) => {
        const c = MARKERS[i % MARKERS.length]!;
        const tilt = jit(px, py) * 14;
        return (
          <g key={i}>
            {glow && <circle cx={px} cy={py + 10} r={15} fill={c} className="ppsc-pulse" style={{ ...T(1.8, -i * 0.45, { lo: "0.15" }), opacity: 0.45 }} />}
            <At x={px} y={py} r={tilt}>
              <Shape d={blob(0, 10, 5, 7)} fill={c} slip={false} w={1.7} />
              <path d={rbox(-3, 0, 6, 4, 1)} className="ppsc-l" style={{ fill: "var(--sc-ink)", strokeWidth: 1 }} />
            </At>
          </g>
        );
      })}
    </>
  );
}

/** A paper plane looping right across the top of the scene, with a dashed trail. */
export function Plane({ dur = 34, delay = 0 }: { dur?: number; delay?: number }) {
  return (
    <g className="ppsc-fly" style={T(dur, delay)}>
      <path d={smooth([[-6, 4], [-30, 10], [-52, 2], [-76, 8]])} className="ppsc-l" style={{ strokeDasharray: "5 7", strokeWidth: 1.6 }} />
      <Shape d={poly([[34, 0], [0, 10], [10, 14]], true, 0.3)} fill={MK.sky} hatch={hatch(8, 8, 10, 6, 3)} />
      <Shape d={poly([[34, 0], [-4, -8], [10, 12]], true, 0.3)} />
    </g>
  );
}

/** A twinkling sparkle. */
export function Twinkle({ x, y, r = 8, c = MK.yellow, dur = 3.4, delay = 0 }: { x: number; y: number; r?: number; c?: string; dur?: number; delay?: number }) {
  return (
    <g className="ppsc-twinkle" style={T(dur, delay)}>
      <Shape d={sparkle(x, y, r)} fill={c} slip={false} w={1.8} />
    </g>
  );
}

/** A doodle star that bobs. */
export function BobStar({ x, y, r = 9, c = MK.pink, dur = 4, delay = 0 }: { x: number; y: number; r?: number; c?: string; dur?: number; delay?: number }) {
  return (
    <g className="ppsc-bob" style={T(dur, delay, { run: -6 })}>
      <Shape d={star(x, y, r)} fill={c} w={1.8} />
    </g>
  );
}

/** Zzz drifting up from x, y. */
export function Snore({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <g key={i} className="ppsc-rise" style={T(3.6, i * 1.2, { run: -30 * s, dx: 14 * s })}>
          <Ink d={zed(x + i * 4 * s, y - i * 6 * s, (7 + i * 2.5) * s)} w={2} />
        </g>
      ))}
    </>
  );
}

/** Steam curling up from x, y. */
export function Steam({ x, y }: { x: number; y: number }) {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <g key={i} className="ppsc-rise" style={T(3.4, i * 1.1, { run: -22, dx: 3 })}>
          <Ink d={smooth([[x + i * 7 - 7, y], [x + i * 7 - 3, y - 7], [x + i * 7 - 8, y - 14], [x + i * 7 - 4, y - 21]])} w={1.8} />
        </g>
      ))}
    </>
  );
}

/* ---------- furniture ---------- */

/** A workbench. x, y: bottom-left on the floor; the top is 120 up. */
export function Bench({ x, y, w, top = 120, drawer, c = MK.yellow }: { x: number; y: number; w: number; top?: number; drawer?: number; c?: string }) {
  return (
    <At x={x} y={y}>
      <Shadow x0={10} x1={w - 10} y={0} />
      <Shape d={rbox(18, -top + 14, 16, top - 14, 3)} fill={c} hatch={hatch(26, -top + 20, 7, top - 26, 7)} />
      <Shape d={rbox(w - 34, -top + 14, 16, top - 14, 3)} fill={c} hatch={hatch(w - 26, -top + 20, 7, top - 26, 7)} />
      <Shape d={rbox(12, -38, w - 24, 9, 2)} fill={c} />
      {drawer !== undefined && (
        <>
          <Shape d={rbox(drawer, -top + 14, 120, 30, 3)} fill={c} />
          <Shape d={rbox(drawer + 48, -top + 26, 24, 6, 3)} fill={MK.pink} />
        </>
      )}
      <Shape d={rbox(0, -top, w, 16, 4)} fill={c} hatch={hatch(w - 60, -top + 3, 56, 10, 6)} />
      <Hatch d={line(40, -top + 8, 130, -top + 8, 0.4) + line(w * 0.45, -top + 6, w * 0.45 + 70, -top + 6, 0.4)} colour={MK.orange} w={1.6} />
    </At>
  );
}

/** A long low cabinet with doors. x, y: bottom-left; h tall. */
export function Cabinet({ x, y, w, h = 70, c = MK.sky }: { x: number; y: number; w: number; h?: number; c?: string }) {
  const doors = Math.max(2, Math.round(w / 150));
  const dw = (w - 20) / doors;
  return (
    <At x={x} y={y}>
      <Shadow x0={8} x1={w - 8} y={0} />
      <Shape d={rbox(6, -8, 18, 8, 1)} fill={MK.pencil} />
      <Shape d={rbox(w - 24, -8, 18, 8, 1)} fill={MK.pencil} />
      <Shape d={rbox(0, -h, w, h - 7, 5)} fill={c} />
      {Array.from({ length: doors }, (_, i) => (
        <g key={i}>
          <Ink d={rbox(10 + i * dw + 3, -h + 12, dw - 6, h - 27, 3)} w={1.6} />
          <Shape d={blob(10 + i * dw + (i % 2 ? 12 : dw - 12), -h / 2 - 3, 3.5, 3.5)} fill={MK.yellow} slip={false} w={1.6} />
        </g>
      ))}
      <Shape d={rbox(-6, -h - 8, w + 12, 10, 3)} fill={c} />
    </At>
  );
}

/** A stool. x: its middle, y: the floor. */
export function Stool({ x, y, c = MK.violet }: { x: number; y: number; c?: string }) {
  return (
    <At x={x} y={y}>
      <Shadow x0={-34} x1={34} y={0} />
      <Ink d={line(-22, -70, -30, 0) + line(22, -70, 30, 0) + line(-3, -70, -4, -3)} w={3.6} />
      <Ink d={line(-27, -28, 27, -28)} w={2.6} />
      <Shape d={rbox(-36, -82, 72, 13, 6)} fill={c} />
    </At>
  );
}

/** A pot plant that sways. x: its middle, y: what it stands on. */
export function Plant({ x, y, pot = MK.orange, s = 1 }: { x: number; y: number; pot?: string; s?: number }) {
  const leaves: Array<[number, number, number]> = [
    [-152, 42, 10],
    [-124, 58, 12],
    [-96, 66, 11],
    [-66, 56, 12],
    [-32, 44, 10],
  ];
  return (
    <At x={x} y={y} s={s}>
      <Shadow x0={-22} x1={22} y={0} />
      <g className="ppsc-sway" style={origin("50% 100%", T(5.2, 0, { a: "2.5deg" }))}>
        {leaves.map(([deg, len, wid]) => {
          const l = leaf(0, -48, deg, len, wid);
          return (
            <g key={deg}>
              <Shape d={l.d} fill={MK.mint} />
              <Ink d={l.vein} w={1.3} />
            </g>
          );
        })}
      </g>
      <Shape d={poly([[-19, -42], [19, -42], [14, 0], [-14, 0]])} fill={pot} hatch={hatch(3, -38, 13, 34, 5)} />
      <Shape d={rbox(-24, -52, 48, 11, 3)} fill={pot} />
    </At>
  );
}

/** A stack of cardboard boxes. x, y: bottom-left. */
export function Boxes({ x, y, flip, words = "spare" }: { x: number; y: number; flip?: boolean; words?: string }) {
  return (
    <At x={x} y={y}>
      <g transform={flip ? "translate(124 0) scale(-1 1)" : undefined}>
        <Shadow x0={4} x1={124} y={0} />
        <Shape d={rbox(0, -72, 124, 72, 4)} fill={MK.orange} hatch={hatch(86, -66, 34, 62, 6)} />
        <Ink d={line(2, -62, 122, -62, 0.4)} w={1.4} />
        <Shape d={rbox(14, -44, 42, 24, 2)} />
        <Hatch d={line(20, -36, 48, -36, 0.3) + line(20, -29, 40, -29, 0.3)} w={1.6} />
        <Ink d={line(88, -32, 88, -50) + line(83, -45, 88, -51) + line(93, -45, 88, -51) + line(100, -32, 100, -50) + line(95, -45, 100, -51) + line(105, -45, 100, -51)} w={1.8} />
        <At x={20} y={-72} r={-3}>
          <Shape d={rbox(0, -52, 86, 52, 4)} fill={MK.orange} hatch={hatch(58, -48, 24, 44, 6)} />
          <Ink d={line(43, -52, 43, -36, 0.3)} w={1.4} />
        </At>
      </g>
      <Words x={52} y={-96} size={14} rotate={-3}>
        {words}
      </Words>
    </At>
  );
}

/** A mug of pencils. x, y: bottom-left; 28 wide. */
export function Mug({ x, y, c = MK.pink, pencils = true }: { x: number; y: number; c?: string; pencils?: boolean }) {
  return (
    <At x={x} y={y}>
      {pencils && (
        <>
          <Tube d={line(8, -24, 0, -62, 0.2)} c={MK.yellow} w={4.5} />
          <Tube d={line(15, -24, 17, -68, 0.2)} c={MK.sky} w={4.5} />
          <Tube d={line(21, -24, 32, -60, 0.2)} c={MK.mint} w={4.5} />
        </>
      )}
      <Ink d={arc(28, -18, 9, 9, -80, 80)} w={3.4} />
      <Shape d={rbox(0, -34, 28, 34, 4)} fill={c} hatch={hatch(17, -30, 9, 27, 4)} />
    </At>
  );
}

/** A laptop, open, screen towards us. x, y: bottom-left; 120 wide. */
export function Laptop({ x, y, c = MK.violet, screen = MK.sky }: { x: number; y: number; c?: string; screen?: string }) {
  return (
    <At x={x} y={y}>
      <Shape d={poly([[12, -9], [17, -88], [105, -88], [110, -9]])} fill={c} />
      <Shape d={rbox(25, -79, 72, 58, 3)} fill={screen} slip={false} />
      <Shape d={poly([[61, -66], [74, -59], [61, -52], [48, -59]])} fill={MK.yellow} slip={false} w={1.6} />
      <Shape d={poly([[48, -59], [61, -52], [61, -38], [48, -45]])} fill={MK.pink} slip={false} w={1.6} />
      <Shape d={poly([[61, -52], [74, -59], [74, -45], [61, -38]])} fill={MK.blue} slip={false} w={1.6} />
      <Shape d={poly([[-4, 0], [126, 0], [115, -10], [7, -10]])} fill={MK.drop} />
      <Ink d={line(50, -4, 72, -4, 0.2)} w={1.4} />
    </At>
  );
}

/** A desk lamp leaning left, with a pool of light that breathes. x: the middle of its foot, y: what it stands on. */
export function Lamp({ x, y, c = MK.pink, shade = MK.yellow, glow = 0.5 }: { x: number; y: number; c?: string; shade?: string; glow?: number }) {
  const [jx, jy] = [-16, -64];
  const [hx, hy] = [-56, -90];
  return (
    <At x={x} y={y}>
      {glow > 0 && (
        <g className="ppsc-pulse" style={T(2.6, 0, { lo: "0.5" })}>
          <path d={poly([[-84, -80], [-48, -64], [-26, 0], [-124, 0]], true, 0.3)} fill={MK.yellow} opacity={glow * 0.7} />
          <path d={blob(-75, 0, 50, 5)} fill={MK.yellow} opacity={glow} />
        </g>
      )}
      <Tube d={line(0, -8, jx, jy, 0.3) + line(jx, jy, hx + 4, hy - 6, 0.3)} c={c} w={3.4} />
      <Shape d={rbox(-27, -10, 54, 10, 5)} fill={c} />
      <Shape d={blob(jx, jy, 5, 5)} fill={MK.yellow} />
      <At x={hx} y={hy} r={25}>
        <Shape d={blob(0, 15, 7, 4.5)} fill={MK.yellow} slip={false} />
        <Shape d={poly([[-9, -9], [9, -9], [21, 13], [-21, 13]])} fill={shade} hatch={hatch(4, -6, 14, 17, 4)} />
      </At>
    </At>
  );
}

/* ---------- filament ---------- */

/** A spool of filament face-on, centred on x, y. Give `spin` (seconds a turn) to turn it. */
export function Spool({ x, y, r = 28, c, spin = 0, rev, tail }: { x: number; y: number; r?: number; c: string; spin?: number; rev?: boolean; tail?: boolean }) {
  return (
    <At x={x} y={y}>
      {tail && <Tube d={smooth([[r * 0.6, r * 0.55], [r * 1.05, r * 0.9], [r * 1.25, r * 0.7], [r * 1.5, r * 0.95]])} c={c} w={2.6} />}
      <Shape d={blob(0, 0, r, r, 0.02, 12)} ink={ring(0, 0, r, r, 0.02, 12)} fill={c} />
      <Hatch d={arc(0, 0, r * 0.7, r * 0.7, 10, 100) + arc(0, 0, r * 0.58, r * 0.58, 20, 90)} />
      <Ink d={ring(0, 0, r * 0.82, r * 0.82, 0.02, 10)} w={1.5} />
      <g className={spin ? `ppsc-spin${rev ? " ppsc-rev" : ""}` : undefined} style={spin ? T(spin) : undefined}>
        <circle r={r * 0.8} fill="none" />
        {[0, 1, 2].map((i) => {
          const a = rad(i * 120 - 90);
          return <Shape key={i} d={blob(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.13, r * 0.13, 0.05, 7)} slip={false} w={1.6} />;
        })}
      </g>
      <Shape d={blob(0, 0, r * 0.3, r * 0.3, 0.03, 8)} />
      <Ink d={ring(0, 0, r * 0.1, r * 0.1, 0, 6)} w={1.5} />
      <Glint d={arc(0, 0, r * 0.9, r * 0.9, 200, 245)} />
    </At>
  );
}

/** A rack of spools on two rods. x, y: bottom-left; 190 × 150. */
export function SpoolRack({ x, y, colours = [MK.pink, MK.yellow, MK.mint, MK.sky, MK.violet, MK.orange] }: { x: number; y: number; colours?: readonly string[] }) {
  return (
    <At x={x} y={y}>
      <Shadow x0={0} x1={190} y={0} />
      <Tube d={line(8, 0, 8, -150, 0.3) + line(182, 0, 182, -150, 0.3)} c={MK.drop} w={6} />
      <Ink d={line(8, -46, 182, -46, 0.4) + line(8, -110, 182, -110, 0.4)} w={3} />
      {colours.slice(0, 6).map((c, i) => (
        <Spool key={i} x={40 + (i % 3) * 55} y={i < 3 ? -122 : -58} r={24} c={c} spin={i === 4 ? 14 : 0} />
      ))}
      <Shape d={rbox(-4, -10, 198, 10, 3)} fill={MK.drop} />
    </At>
  );
}

/** Shelves of labelled bins. x, y: bottom-left; w × h. `rows` lists what each shelf holds, top first. */
export function BinShelves({ x, y, w = 270, h = 250, rows }: { x: number; y: number; w?: number; h?: number; rows: ReadonlyArray<ReadonlyArray<Bin | null>> }) {
  const gap = h / rows.length;
  return (
    <At x={x} y={y}>
      <Shadow x0={-4} x1={w + 4} y={0} />
      <Shape d={rbox(0, -h - 10, 11, h + 10, 2)} fill={MK.yellow} />
      <Shape d={rbox(w - 11, -h - 10, 11, h + 10, 2)} fill={MK.yellow} />
      {rows.map((row, r) => {
        const base = -h + gap * (r + 1) - 12;
        const bw = (w - 22 - (row.length + 1) * 8) / row.length;
        return (
          <g key={r}>
            {row.map((bin, i) => (bin ? <BinBox key={i} x={11 + 8 + i * (bw + 8)} y={base} w={bw} h={Math.min(58, gap - 22)} {...bin} /> : null))}
            <Shape d={rbox(-6, base, w + 12, 9, 2)} fill={MK.yellow} hatch={hatch(w - 40, base + 2, 36, 6, 5)} />
          </g>
        );
      })}
      <Shape d={rbox(-6, -h - 14, w + 12, 9, 2)} fill={MK.yellow} />
    </At>
  );
}

export type Bin = { c: string; label?: string; peek?: "gear" | "rocket" | "tentacle" | "spool" | "star" };

/** One bin, front on. x, y: bottom-left. */
function BinBox({ x, y, w, h, c, label, peek }: Bin & { x: number; y: number; w: number; h: number }) {
  return (
    <At x={x} y={y}>
      <path d={poly([[3, -h - 6], [w - 3, -h - 6], [w, -h], [0, -h]], true, 0.3)} className="ppsc-l" style={{ fill: MK.pencil, strokeWidth: 1.8 }} />
      {peek === "gear" && <Gear cx={w * 0.62} cy={-h - 4} r={12} c={MK.mint} />}
      {peek === "rocket" && <Rocket x={w * 0.35} y={-h + 18} s={11} c={MK.violet} />}
      {peek === "tentacle" && <Tube d={smooth([[w * 0.3, -h + 2], [w * 0.26, -h - 10], [w * 0.36, -h - 18], [w * 0.44, -h - 12]])} c={MK.pink} w={5} />}
      {peek === "spool" && <Spool x={w * 0.6} y={-h - 2} r={13} c={MK.orange} />}
      {peek === "star" && <Shape d={star(w * 0.7, -h - 10, 9)} fill={MK.yellow} w={1.8} />}
      <Shape d={poly([[0, -h], [w, -h], [w - 5, 0], [5, 0]])} fill={c} hatch={hatch(w - 18, -h + 4, 12, h - 8, 5)} />
      {label && (
        <>
          <Shape d={rbox(w / 2 - 19, -h + 12, 38, 17, 2)} slip={false} w={1.6} />
          <Words x={w / 2} y={-h + 25} size={11}>
            {label}
          </Words>
        </>
      )}
    </At>
  );
}

/* ---------- printed things ---------- */

/** A printed cube. x: its middle, y: what it stands on; s: edge length. */
export function Cube({ x, y, s = 16, c = MK.blue }: { x: number; y: number; s?: number; c?: string }) {
  const k = s * 0.87;
  return (
    <At x={x} y={y}>
      <Shape d={poly([[0, 0], [k, -s * 0.5], [k, -s * 1.5], [0, -s * 2], [-k, -s * 1.5], [-k, -s * 0.5]])} fill={c} hatch={hatch(2, -s * 1.4, k - 3, s * 1.2, 4)} />
      <Ink d={line(-k, -s * 1.5, 0, -s) + line(0, -s, k, -s * 1.5) + line(0, -s, 0, 0)} w={1.8} />
    </At>
  );
}

/** A printed octopus. x: its middle, y: what it stands on. */
export function Octopus({ x, y, s = 14, c = MK.pink }: { x: number; y: number; s?: number; c?: string }) {
  return (
    <At x={x} y={y}>
      {[-1, -0.35, 0.35, 1].map((k) => (
        <Tube key={k} d={smooth([[k * s * 0.5, -s * 0.9], [k * s * 0.9, -s * 0.4], [k * s * 1.2, -s * 0.1], [k * s * 1.45, -s * 0.35]])} c={c} w={s * 0.32} />
      ))}
      <Shape d={blob(0, -s * 1.35, s * 0.85, s * 0.78)} fill={c} />
      <path d={`M${-s * 0.3} ${-s * 1.4}h.01M${s * 0.3} ${-s * 1.4}h.01`} className="ppsc-l" style={{ strokeWidth: 3.2 }} />
      <Ink d={arc(0, -s * 1.22, s * 0.2, s * 0.14, 20, 160)} w={1.5} />
    </At>
  );
}

/** A printed gear, centred on cx, cy. */
export function Gear({ cx, cy, r = 14, c = MK.mint, teeth = 8, spin = 0 }: { cx: number; cy: number; r?: number; c?: string; teeth?: number; spin?: number }) {
  const pts: Pt[] = [];
  for (let i = 0; i < teeth * 4; i += 1) {
    const a = ((i - 0.5) / (teeth * 4)) * Math.PI * 2;
    const out = i % 4 === 1 || i % 4 === 2;
    pts.push([cx + Math.cos(a) * r * (out ? 1 : 0.76), cy + Math.sin(a) * r * (out ? 1 : 0.76)]);
  }
  return (
    <g className={spin ? "ppsc-spin" : undefined} style={spin ? T(spin) : undefined}>
      <Shape d={poly(pts, true, 0.2)} fill={c} w={1.9} />
      <Shape d={blob(cx, cy, r * 0.3, r * 0.3)} w={1.7} />
    </g>
  );
}

/** A printed rocket. x: its middle, y: its base. */
export function Rocket({ x, y, s = 12, c = MK.violet }: { x: number; y: number; s?: number; c?: string }) {
  return (
    <At x={x} y={y}>
      <Shape d={poly([[-s * 0.5, -s * 0.9], [-s * 1.0, 0], [-s * 0.3, -s * 0.2]], true, 0.3)} fill={MK.pink} />
      <Shape d={poly([[s * 0.5, -s * 0.9], [s * 1.0, 0], [s * 0.3, -s * 0.2]], true, 0.3)} fill={MK.pink} />
      <Shape d={smooth([[0, -s * 3], [s * 0.62, -s * 1.9], [s * 0.5, -s * 0.2], [-s * 0.5, -s * 0.2], [-s * 0.62, -s * 1.9]], true)} fill={c} hatch={hatch(s * 0.1, -s * 1.8, s * 0.4, s * 1.4, 4)} />
      <Shape d={blob(0, -s * 1.85, s * 0.3, s * 0.3)} fill={MK.sky} slip={false} w={1.7} />
    </At>
  );
}

/** A printed vase with its layer lines. x: its middle, y: what it stands on. */
export function Vase({ x, y, s = 16, c = MK.yellow }: { x: number; y: number; s?: number; c?: string }) {
  const prof: Pt[] = [
    [0.5, 0],
    [0.75, -0.6],
    [0.5, -1.25],
    [0.38, -1.6],
    [0.55, -1.95],
  ];
  const right = prof.map(([px, py]) => [px * s, py * s] as Pt);
  const left = [...prof].reverse().map(([px, py]) => [-px * s, py * s] as Pt);
  let layers = "";
  for (let i = 1; i < 7; i += 1) {
    const t = i / 7;
    const yy = -1.95 * s * t;
    const seg = Math.min(prof.length - 2, Math.floor(t * (prof.length - 1)));
    const u = t * (prof.length - 1) - seg;
    const wx = (prof[seg]![0] * (1 - u) + prof[seg + 1]![0] * u) * s - 2;
    layers += line(-wx, yy, wx, yy, 0.2);
  }
  return (
    <At x={x} y={y}>
      <Shape d={smooth([...right, ...left], true)} fill={c} />
      <Hatch d={layers} w={1.1} />
      <Shape d={blob(0, -1.95 * s, 0.55 * s, 0.15 * s)} w={1.7} />
    </At>
  );
}

/** A printed boat (every printer's first print). x: its middle, y: its keel. */
export function Boat({ x, y, s = 14, c = MK.orange }: { x: number; y: number; s?: number; c?: string }) {
  return (
    <At x={x} y={y}>
      <Shape d={rbox(s * 0.12, -s * 1.85, s * 0.3, s * 0.55, 2)} fill={MK.pink} />
      <Shape d={rbox(-s * 0.55, -s * 1.4, s * 1.0, s * 0.8, 3)} fill={c} />
      <Shape d={blob(-s * 0.15, -s * 1.02, s * 0.17, s * 0.17)} w={1.5} />
      <Shape d={poly([[-s * 1.25, -s * 0.65], [s * 1.35, -s * 0.72], [s * 0.95, 0], [-s * 0.95, 0]])} fill={c} hatch={hatch(-s * 0.4, -s * 0.6, s * 1.2, s * 0.5, 4)} />
    </At>
  );
}

/** Any of the printed things by name, standing at x, y. */
export function Part({ kind, x, y, c, s }: { kind: PartKind; x: number; y: number; c: string; s?: number }) {
  switch (kind) {
    case "cube":
      return <Cube x={x} y={y} c={c} s={s ?? 15} />;
    case "octopus":
      return <Octopus x={x} y={y} c={c} s={s ?? 15} />;
    case "gear":
      return <Gear cx={x} cy={y - (s ?? 16)} r={s ?? 16} c={c} />;
    case "rocket":
      return <Rocket x={x} y={y} c={c} s={s ?? 12} />;
    case "vase":
      return <Vase x={x} y={y} c={c} s={s ?? 17} />;
    case "boat":
      return <Boat x={x} y={y} c={c} s={s ?? 15} />;
  }
}
export type PartKind = "cube" | "octopus" | "gear" | "rocket" | "vase" | "boat";

/* ---------- machines ---------- */

/** A conveyor belt from x0 to x1 with its top at `top`, standing on the floor at y. Its rollers turn and its belt runs right. */
export function Conveyor({ x0, x1, top, y, speed = 26 }: { x0: number; x1: number; top: number; y: number; speed?: number }) {
  const legs: number[] = [];
  for (let lx = x0 + 70; lx < x1 - 40; lx += 260) legs.push(lx);
  const rollers: number[] = [];
  for (let rx = x0 + 14; rx <= x1 - 14; rx += 104) rollers.push(rx);
  return (
    <>
      <Shadow x0={x0} x1={x1} y={y} />
      {legs.map((lx) => (
        <Ink key={lx} d={line(lx - 12, top + 20, lx - 22, y) + line(lx + 12, top + 20, lx + 22, y) + line(lx - 17, y - 34, lx + 17, y - 34)} w={3.2} />
      ))}
      <Shape d={rbox(x0, top, x1 - x0, 26, 12)} fill={MK.sky} />
      <path d={line(x0 + 14, top + 3.5, x1 - 14, top + 3.5, 0.2)} className="ppsc-l ppsc-dash" style={{ strokeDasharray: "12 14", strokeWidth: 1.5, ...T(26 / speed, 0, { run: -26 }) }} />
      {rollers.map((rx) => (
        <g key={rx}>
          <Shape d={blob(rx, top + 14, 7.5, 7.5)} fill={MK.yellow} slip={false} w={1.8} />
          <g className="ppsc-spin" style={T((2 * Math.PI * 7.5) / speed)}>
            <Ink d={line(rx - 5, top + 14, rx + 5, top + 14, 0) + line(rx, top + 9, rx, top + 19, 0)} w={1.5} />
          </g>
        </g>
      ))}
    </>
  );
}

/**
 * An enclosed printer (the H2C or P2S kind): a box with a glass door, the
 * filament box on top, a toolhead that runs to and fro with a glowing nozzle,
 * and a print that grows on the bed. x, y: bottom-left.
 */
export function BoxPrinter({
  x,
  y,
  w = 140,
  h = 156,
  body,
  trim = MK.pink,
  print = MK.blue,
  lit,
  head = 3.4,
  delay = 0,
  ams = true,
  children,
}: {
  x: number;
  y: number;
  w?: number;
  h?: number;
  body?: string;
  trim?: string;
  print?: string;
  lit?: boolean;
  head?: number;
  delay?: number;
  ams?: boolean;
  children?: ReactNode;
}) {
  const door = { x: 14, y: -h + 34, w: w - 28, h: h - 56 };
  const rail = door.y + 18;
  const bed = door.y + door.h - 10;
  const run = door.w - 50;
  const cx = door.x + door.w / 2;
  return (
    <At x={x} y={y}>
      <Shadow x0={4} x1={w - 4} y={0} />
      {ams && (
        <>
          <Shape d={rbox(12, -h - 26, w - 24, 30, 5)} fill={MK.drop} />
          {[0, 1, 2, 3].map((i) => (
            <Shape key={i} d={blob(28 + i * ((w - 56) / 3), -h - 12, 7, 7)} fill={MARKERS[(i + Math.round(x / 97)) % MARKERS.length]} slip={false} w={1.6} />
          ))}
        </>
      )}
      <Shape d={rbox(10, -6, 22, 6, 1)} fill={MK.pencil} />
      <Shape d={rbox(w - 32, -6, 22, 6, 1)} fill={MK.pencil} />
      <Shape d={rbox(0, -h, w, h - 5, 8)} fill={body} hatch={hatch(w - 13, -h + 10, 10, h - 24, 7)} />
      <Shape d={rbox(14, -h + 9, 40, 14, 3)} fill={MK.pencil} slip={false} />
      <Ink d={line(20, -h + 16, 36, -h + 16, 0)} w={2} o={0.6} />
      <g className="ppsc-blink" style={T(2.4, delay)}>
        <Shape d={blob(w - 22, -h + 16, 5, 5)} fill={MK.mint} slip={false} w={1.7} />
      </g>
      <Shape d={rbox(door.x, door.y, door.w, door.h, 5)} fill={lit ? MK.yellow : MK.sky} slip={false} />
      <Ink d={line(door.x + 8, rail, door.x + door.w - 8, rail, 0.2)} w={3} />
      <Shape d={rbox(door.x + 10, bed, door.w - 20, 6, 2)} fill={MK.pencil} slip={false} w={1.8} />
      <g className="ppsc-grow" style={origin("50% 100%", T(16, delay))}>{children ?? <GrowingPrint cx={cx} y={bed} c={print} />}</g>
      <g className="ppsc-shuttle" style={T(head, delay, { run })}>
        <At x={door.x + 11} y={rail}>
          <Shape d={poly([[10, 13], [18, 13], [16, 21], [12, 21]])} fill={MK.orange} slip={false} w={1.8} />
          <Shape d={rbox(0, -10, 28, 24, 4)} fill={trim} hatch={hatch(16, -7, 10, 18, 4)} />
          <circle cx={14} cy={23.5} r={4} fill={MK.yellow} className="ppsc-pulse" style={T(0.9, delay, { lo: "0.3" })} />
        </At>
      </g>
      <Glint d={line(door.x + 9, door.y + 44, door.x + 30, door.y + 14) + line(door.x + 10, door.y + 62, door.x + 20, door.y + 50)} />
    </At>
  );
}

/** What a printer is making: a little bracket with its layer lines. Stands on y, centred on cx. */
function GrowingPrint({ cx, y, c }: { cx: number; y: number; c: string }) {
  let layers = "";
  for (let i = 1; i < 6; i += 1) layers += line(cx - 15, y - i * 5, cx + 15, y - i * 5, 0.1);
  return (
    <>
      <Shape d={poly([[cx - 17, y], [cx + 17, y], [cx + 17, y - 14], [cx + 6, y - 14], [cx + 6, y - 30], [cx - 17, y - 30]])} fill={c} />
      <Hatch d={layers} w={1} />
    </>
  );
}

/** An open printer (the bed-slinger kind): a frame on a base, the head on its arm, a spool on top. x, y: bottom-left. */
export function OpenPrinter({ x, y, w = 150, h = 150, body = MK.drop, trim = MK.orange, spool = MK.mint, print = MK.pink, head = 2.8, delay = 0 }: { x: number; y: number; w?: number; h?: number; body?: string; trim?: string; spool?: string; print?: string; head?: number; delay?: number }) {
  const arm = -h + 46;
  const bed = -32;
  const run = w - 90;
  return (
    <At x={x} y={y}>
      <Shadow x0={0} x1={w} y={0} />
      <Spool x={w - 19} y={-h - 26} r={21} c={spool} spin={18} />
      <Ink d={line(w - 19, -h - 4, w - 19, -h + 4)} w={3} />
      <Shape d={rbox(w - 27, -h, 16, h - 18, 3)} fill={MK.pencil} hatch={hatch(w - 22, -h + 6, 8, h - 30, 5)} />
      <Shape d={rbox(0, -20, w, 20, 6)} fill={body} />
      <Shape d={rbox(10, -15, 26, 10, 2)} fill={MK.pencil} slip={false} w={1.6} />
      <Shape d={rbox(14, bed, w - 56, 7, 2)} fill={MK.pencil} slip={false} />
      <g className="ppsc-grow" style={origin("50% 100%", T(18, delay))}>
        <Vase x={14 + (w - 56) / 2} y={bed} s={12} c={print} />
      </g>
      <Shape d={rbox(16, arm, w - 40, 10, 3)} fill={body} />
      <g className="ppsc-shuttle" style={T(head, delay, { run })}>
        <At x={22} y={arm}>
          <Shape d={poly([[9, 16], [17, 16], [15, 24], [11, 24]])} fill={MK.orange} slip={false} w={1.8} />
          <Shape d={rbox(0, -8, 26, 26, 4)} fill={trim} hatch={hatch(15, -5, 9, 20, 4)} />
          <circle cx={13} cy={26.5} r={4} fill={MK.yellow} className="ppsc-pulse" style={T(0.8, delay, { lo: "0.3" })} />
        </At>
      </g>
    </At>
  );
}

/** A build plate lying on a bench in perspective with a few parts on it. x, y: front-left corner. */
export function BuildPlate({ x, y, w = 230, d = 64 }: { x: number; y: number; w?: number; d?: number }) {
  const skew = 40;
  const top: Pt[] = [
    [0, 0],
    [w, 0],
    [w + skew, -d],
    [skew, -d],
  ];
  let grid = "";
  for (let i = 1; i < 6; i += 1) grid += line((w * i) / 6, 0, (w * i) / 6 + skew, -d, 0.2);
  for (let j = 1; j < 3; j += 1) grid += line((skew * j) / 3, (-d * j) / 3, w + (skew * j) / 3, (-d * j) / 3, 0.2);
  return (
    <At x={x} y={y}>
      <Shape d={poly([[0, 0], [w, 0], [w, 8], [0, 8]])} fill={MK.pencil} />
      <Shape d={poly(top)} fill={MK.drop} />
      <Hatch d={grid} w={1.1} />
      <Cube x={58} y={-20} s={12} c={MK.blue} />
      <Octopus x={118} y={-34} s={11} c={MK.pink} />
      <Gear cx={176} cy={-30} r={13} c={MK.mint} />
      <Vase x={210} y={-12} s={12} c={MK.yellow} />
    </At>
  );
}

/* ---------- a few more bits ---------- */

/** Bunting strung from a to b: little marker pennants that flutter. */
export function Bunting({ ax, ay, bx, by, sag = 30, flags = 12 }: { ax: number; ay: number; bx: number; by: number; sag?: number; flags?: number }) {
  const at = (t: number): Pt => [ax + (bx - ax) * t, ay + (by - ay) * t + sag * 4 * t * (1 - t)];
  return (
    <>
      <Ink d={smooth(Array.from({ length: 9 }, (_, i) => at(i / 8)))} w={1.6} />
      {Array.from({ length: flags }, (_, i) => {
        const [px, py] = at((i + 0.25) / flags);
        const [qx, qy] = at((i + 0.85) / flags);
        const mx = (px + qx) / 2;
        return (
          <g key={i} className="ppsc-sway" style={origin("50% 0%", T(2.2 + hash(i) * 1.4, -hash(i, 2) * 2, { a: "5deg" }))}>
            <Shape d={poly([[px, py], [qx, qy], [mx + jit(i) * 3, (py + qy) / 2 + 30]], true, 0.3)} fill={MARKERS[i % MARKERS.length]} w={1.8} />
          </g>
        );
      })}
    </>
  );
}

/** A sketch pinned to the wall. x, y: top-left; it hangs a little crooked. */
export function PinnedSheet({ x, y, w = 110, h = 84, tilt = -4 }: { x: number; y: number; w?: number; h?: number; tilt?: number }) {
  return (
    <At x={x} y={y} r={tilt}>
      <Shape d={rbox(0, 0, w, h, 2)} />
      <Ink d={rbox(12, 16, w - 24, h - 30, 3)} w={1.4} o={0.7} />
      <Cube x={34} y={h - 22} s={9} c={MK.sky} />
      <Gear cx={64} cy={h - 36} r={9} c={MK.mint} />
      <Shape d={blob(88, h - 30, 6, 6)} fill={MK.pink} slip={false} w={1.6} />
      <Hatch d={line(12, 8, 60, 8, 0.3)} w={1.6} />
      <Shape d={blob(w / 2, 2, 4.5, 4.5)} fill={MK.pink} slip={false} />
    </At>
  );
}

/** An open crate or bin on the floor. x, y: bottom-left. Things inside are drawn by `children`, before the front. */
export function Crate({ x, y, w = 120, h = 100, c = MK.orange, label, children }: { x: number; y: number; w?: number; h?: number; c?: string; label?: string; children?: ReactNode }) {
  return (
    <At x={x} y={y}>
      <Shadow x0={2} x1={w} y={0} />
      <path d={poly([[4, -h - 8], [w - 4, -h - 8], [w, -h], [0, -h]], true, 0.3)} className="ppsc-l" style={{ fill: MK.pencil, strokeWidth: 1.8 }} />
      {children}
      <Shape d={poly([[0, -h], [w, -h], [w - 6, 0], [6, 0]])} fill={c} hatch={hatch(w - 30, -h + 6, 22, h - 12, 6)} />
      <Ink d={line(4, -h + 22, w - 4, -h + 22, 0.4)} w={1.4} />
      {label && (
        <>
          <Shape d={rbox(w / 2 - 30, -h + 34, 60, 24, 2)} slip={false} w={1.7} />
          <Words x={w / 2} y={-h + 51} size={15} rotate={-2}>
            {label}
          </Words>
        </>
      )}
    </At>
  );
}

/** A round floor cushion. x: its middle, y: the floor. */
export function Cushion({ x, y, c = MK.pink }: { x: number; y: number; c?: string }) {
  return (
    <At x={x} y={y}>
      <Shadow x0={-50} x1={50} y={0} />
      <Shape d={blob(0, -16, 54, 17)} ink={ring(0, -16, 54, 17)} fill={c} hatch={hatch(14, -26, 34, 18, 5)} />
      <Ink d={arc(0, -20, 30, 7, 200, 340)} w={1.4} />
      <Shape d={blob(0, -24, 4, 3)} fill={MK.yellow} slip={false} w={1.4} />
    </At>
  );
}
