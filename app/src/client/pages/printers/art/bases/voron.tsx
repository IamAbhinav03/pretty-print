import { Hatch, Ink, MK, Shape, hatch, line, poly, rbox } from "@client/ui/scene/ink";

import { CX, ChamberLight, FLOOR, Feet, Lamp, Screen, TIP, WindowGlint, glassOf, sinking, Extrusion } from "../common";
import type { Base, Ctx, Drawn } from "../types";

/*
 * The Vorons: a cube of dark extrusion with clear panels, printed corners in
 * the accent, a skirt underneath with the little display and the logo, and
 * a CoreXY gantry near the top. The 2.4 wears a top hat and has two doors
 * meeting in the middle; the 0 is the same family at about 60%.
 */

type Size = {
  w: number;
  /** The skirt under the frame. */
  skirt: number;
  /** The frame cube. */
  frame: number;
  /** The top hat over it (none on the 0). */
  hat: number;
  /** How thick the extrusion is drawn. */
  bar: number;
  /** The printed corner blocks. */
  corner: number;
  head: number;
  pace: number;
  /** The gantry, down from the frame's top inside edge. */
  drop: number;
  doors: 1 | 2;
};

const V2: Size = { w: 188, skirt: 28, frame: 154, hat: 22, bar: 9, corner: 17, head: 40, pace: 1.35, drop: 25, doors: 2 };
const V0: Size = { w: 118, skirt: 19, frame: 114, hat: 0, bar: 7, corner: 13, head: 32, pace: 0.95, drop: 19, doors: 1 };

/** The Voron mark: a hexagon with two slashes through it. */
function Logo({ x, y, r, c }: { x: number; y: number; r: number; c: string }) {
  const pts = Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i + Math.PI / 6;
    return [x + Math.cos(a) * r, y + Math.sin(a) * r] as const;
  });
  return (
    <>
      <Shape d={poly(pts, true, 0.3)} fill={c} slip={false} w={1.6} />
      <path d={line(x - r * 0.45, y + r * 0.45, x - r * 0.05, y - r * 0.5, 0) + line(x + r * 0.05, y + r * 0.5, x + r * 0.45, y - r * 0.45, 0)} stroke="#0d0b1f" strokeWidth={1.8} strokeLinecap="round" fill="none" />
    </>
  );
}

function voron(ctx: Ctx, s: Size): Drawn {
  const { w, bar } = s;
  const bx0 = CX - w / 2;
  const bx1 = CX + w / 2;
  const by1 = FLOOR - 5;
  const sk0 = by1 - s.skirt;
  const fy1 = sk0;
  const fy0 = fy1 - s.frame;
  const hy0 = fy0 - s.hat;
  const top = s.hat ? hy0 : fy0;

  // The chamber, inside the frame.
  const cx0 = bx0 + bar;
  const cx1 = bx1 - bar;
  const cy0 = fy0 + bar;
  const cy1 = fy1 - bar;
  const cw = cx1 - cx0;
  const chamber = rbox(cx0, cy0, cw, cy1 - cy0, 2, 0.4);

  // The gantry, and the rails the bed rides down.
  const rail = cy0 + s.drop;
  const tip = rail + TIP;
  const zL = cx0 + 12;
  const zR = cx1 - 12;
  const big = s.doors === 2;

  // Printed corners and panel clips, in the accent.
  const c = s.corner;
  const corners = [
    [bx0 - 2, fy0 - 2],
    [bx1 - c + 2, fy0 - 2],
    [bx0 - 2, fy1 - c + 2],
    [bx1 - c + 2, fy1 - c + 2],
  ] as const;
  const clips = big
    ? ([
        [bx0 - 1, (fy0 + fy1) / 2 - 5, 7, 10],
        [bx1 - 6, (fy0 + fy1) / 2 - 5, 7, 10],
        [CX - 32, fy0 + 1, 12, 7],
        [CX + 20, fy0 + 1, 12, 7],
        [CX - 32, fy1 - 8, 12, 7],
        [CX + 20, fy1 - 8, 12, 7],
      ] as const)
    : ([
        [bx0 - 1, (fy0 + fy1) / 2 - 4, 6, 8],
        [bx1 - 5, (fy0 + fy1) / 2 - 4, 6, 8],
      ] as const);

  return {
    anchors: {
      span: { x0: bx0, x1: bx1, y0: top, y1: by1 },
      top: { x0: bx0, x1: bx1, y: top + 2 },
      left: [bx0, fy0 + (big ? 30 : 22)],
      right: [bx1, fy0 + (big ? 30 : 22)],
      feed: { left: [bx0 + 30, top], right: [bx1 - (big ? 34 : 24), top] },
      rail: { y: rail, home: rail, x0: cx0, x1: cx1, cx: CX, head: s.head, pace: s.pace, shape: "burner" },
      bed: { cx: CX, y: sinking(ctx, tip, cy1 - (big ? 16 : 10)), w: cw },
      chamber: { x: cx0, y: cy0, w: cw, h: cy1 - cy0, d: chamber },
      cable: { at: [bx1 - 2, sk0 + s.skirt / 2], dir: 1 },
    },
    back: (
      <>
        <Feet x0={bx0} x1={bx1} y1={by1} inset={big ? 10 : 6} w={big ? 24 : 18} />

        {/* the top hat: a short clear box with its own frame and corners */}
        {s.hat > 0 && (
          <>
            <Shape d={rbox(bx0 + 3, hy0, w - 6, s.hat + 3, 3)} fill={glassOf(ctx)} slip={false} />
            <Extrusion x={bx0 + 2} y={hy0} w={w - 4} h={7} />
            <Shape d={rbox(bx0, hy0 - 2, 15, s.hat + 2, 3)} fill={ctx.accent} slip={false} w={1.8} />
            <Shape d={rbox(bx1 - 15, hy0 - 2, 15, s.hat + 2, 3)} fill={ctx.accent} slip={false} w={1.8} />
            <Hatch d={hatch(bx1 - 40, hy0 + 8, 22, s.hat - 8, 5)} />
          </>
        )}

        {/* the skirt, with its display, the logo and the lamp */}
        <Shape d={rbox(bx0, sk0 - 2, w, s.skirt + 2, 4)} fill={MK.pencil} slip={false} />
        <Hatch d={hatch(bx1 - 30, sk0 + 3, 24, s.skirt - 6, 5)} colour="#0d0b1f" />
        <Shape d={rbox(bx0 - 1, sk0 - 2, big ? 20 : 14, s.skirt + 2, 4)} fill={ctx.accent} slip={false} w={1.8} />
        <Shape d={rbox(bx1 - (big ? 19 : 13), sk0 - 2, big ? 20 : 14, s.skirt + 2, 4)} fill={ctx.accent} slip={false} w={1.8} />
        {big ? (
          <>
            <Shape d={rbox(bx0 + 28, sk0 + 4, 44, s.skirt - 9, 3)} fill={ctx.accent} slip={false} w={1.7} />
            <Screen ctx={ctx} x={bx0 + 31} y={sk0 + 6.5} w={30} h={s.skirt - 14} />
            <Shape d={rbox(bx0 + 63.5, sk0 + 8, 6, 6, 3)} fill={MK.drop} slip={false} w={1.4} />
            <Logo x={CX + 6} y={sk0 + s.skirt / 2 - 1} r={8} c={ctx.accent} />
            <Ink d={[0, 1, 2].map((i) => line(CX + 26 + i * 8, sk0 + 8, CX + 26 + i * 8, sk0 + s.skirt - 9, 0)).join("")} w={1.8} o={0.55} />
            <Lamp ctx={ctx} x={bx1 - 34} y={sk0 + s.skirt / 2 - 1} r={5.5} />
          </>
        ) : (
          <>
            <Screen ctx={ctx} x={bx0 + 19} y={sk0 + 3} w={30} h={s.skirt - 8} />
            <Logo x={CX + 10} y={sk0 + s.skirt / 2 - 1} r={6} c={ctx.accent} />
            <Lamp ctx={ctx} x={bx1 - 24} y={sk0 + s.skirt / 2 - 1} r={4.5} />
          </>
        )}

        {/* the clear panels behind the frame */}
        <Shape d={rbox(bx0 + bar / 2, fy0 + bar / 2, w - bar, s.frame - bar, 3)} fill={glassOf(ctx)} slip={false} />
      </>
    ),
    inside: (
      <>
        <ChamberLight ctx={ctx} x={cx0} y={cy0} w={cw} h={cy1 - cy0} />
        {/* the rails the bed rides, and the belts across the top */}
        <Ink d={line(zL, cy0, zL, cy1, 0.1) + line(zR, cy0, zR, cy1, 0.1)} w={2.4} o={0.5} />
        <Ink d={line(cx0 + 4, cy0 + 5, cx1 - 4, cy0 + 5, 0.2)} w={1.4} o={0.4} />
      </>
    ),
    bed: (
      <>
        <Shape d={rbox(zL - 6, 1, 13, 12, 3)} fill={MK.drop} slip={false} w={1.6} />
        <Shape d={rbox(zR - 7, 1, 13, 12, 3)} fill={MK.drop} slip={false} w={1.6} />
        <Shape d={rbox(cx0 + 14, 3, cw - 28, 7, 2)} fill={MK.pencil} slip={false} />
        <Shape d={rbox(cx0 + 17, 0, cw - 34, 4, 1.5)} fill={MK.drop} slip={false} w={1.6} />
      </>
    ),
    gantry: (
      <>
        <Extrusion x={cx0 + 6} y={rail - 4} w={cw - 12} h={8} />
        {/* the XY joints at either end */}
        <Shape d={rbox(cx0 - 2, rail - 9, big ? 18 : 14, 18, 3)} fill={ctx.accent} slip={false} w={1.8} />
        <Shape d={rbox(cx1 - (big ? 16 : 12), rail - 9, big ? 18 : 14, 18, 3)} fill={ctx.accent} slip={false} w={1.8} />
      </>
    ),
    glass: <WindowGlint ctx={ctx} x={cx0} y={cy0 - (big ? 0 : 12)} />,
    front: (
      <>
        {/* the frame in front of it all */}
        <Extrusion x={bx0} y={fy0} w={bar} h={s.frame} />
        <Extrusion x={bx1 - bar} y={fy0} w={bar} h={s.frame} />
        <Extrusion x={bx0 + bar - 1} y={fy0} w={w - 2 * bar + 2} h={bar} />
        <Extrusion x={bx0 + bar - 1} y={fy1 - bar} w={w - 2 * bar + 2} h={bar} />
        {corners.map(([x, y], i) => (
          <Shape key={i} d={rbox(x, y, c, c, 3)} fill={ctx.accent} hatch={i % 2 ? hatch(x + c - 7, y + 3, 5, c - 6, 3) : undefined} slip={false} w={1.8} />
        ))}
        {clips.map(([x, y, cw2, ch], i) => (
          <Shape key={i} d={rbox(x, y, cw2, ch, 2)} fill={ctx.accent} slip={false} w={1.5} />
        ))}
        {/* the doors' seam and their handles */}
        {big ? (
          <>
            <Ink d={line(CX, cy0 + 2, CX, cy1 - 2, 0.1)} w={1.6} o={0.55} />
            <Shape d={rbox(CX - 10, cy1 - 40, 6, 26, 3)} fill={ctx.accent} slip={false} w={1.7} />
            <Shape d={rbox(CX + 4, cy1 - 40, 6, 26, 3)} fill={ctx.accent} slip={false} w={1.7} />
          </>
        ) : (
          <Shape d={rbox(cx1 - 11, cy1 - 34, 6, 22, 3)} fill={ctx.accent} slip={false} w={1.6} />
        )}
      </>
    ),
  };
}

export const voron2: Base = (ctx) => voron(ctx, V2);
export const voron0: Base = (ctx) => voron(ctx, V0);
