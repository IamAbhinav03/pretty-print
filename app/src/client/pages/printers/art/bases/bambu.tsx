import { Hatch, Ink, MK, Shape, Tube, hatch, line, rbox } from "@client/ui/scene/ink";

import { CX, ChamberLight, FLOOR, Feet, Lamp, Screen, TIP, WindowGlint, glassOf, sinking } from "../common";
import type { Base, Ctx, Drawn } from "../types";

/*
 * Bambu Lab's boxes, as they were first drawn: the H2 the pale wide one, the
 * P2 the dark one, both with a door over the chamber, a screen and lamp on
 * the brow, and a strip of trim along the bottom in the accent.
 */

type Model = {
  w: number;
  h: number;
  body: string;
  /** Hatching on the shaded side: ink is too faint on a dark body. */
  shade?: string;
  head: number;
  /** Seconds for one pass of the head, so two printers side by side keep their own time. */
  pace: number;
};

const H2: Model = { w: 256, h: 196, body: MK.pale, head: 52, pace: 1.6 };
const P2: Model = { w: 200, h: 172, body: MK.pencil, shade: "#0d0b1f", head: 40, pace: 1.25 };

function bambu(ctx: Ctx, m: Model): Drawn {
  // The body stands on its feet; the filament box sits on top.
  const bx0 = CX - m.w / 2;
  const bx1 = CX + m.w / 2;
  const by1 = FLOOR - 5;
  const by0 = by1 - m.h;

  // The door, and the chamber behind it.
  const dx0 = bx0 + 13;
  const dx1 = bx1 - 13;
  const dy0 = by0 + 40;
  const dy1 = by1 - 18;
  const dw = dx1 - dx0;
  const door = rbox(dx0, dy0, dw, dy1 - dy0, 6);

  // The gantry, the nozzle's tip, and the rods the bed rides on.
  const rail = dy0 + 20;
  const tip = rail + TIP;
  const rodL = dx0 + 14;
  const rodR = dx1 - 14;

  return {
    anchors: {
      span: { x0: bx0, x1: bx1, y0: by0, y1: by1 },
      top: { x0: CX - 80, x1: CX + 80, y: by0 },
      left: [bx0, by0 + 34],
      right: [bx1, by0 + 34],
      feed: { left: [bx0 + 34, by0], right: [bx1 - 34, by0] },
      rail: { y: rail, home: rail, x0: dx0, x1: dx1, cx: CX, head: m.head, pace: m.pace, shape: "box" },
      bed: { cx: CX, y: sinking(ctx, tip, dy1 - 16), w: dw },
      chamber: { x: dx0, y: dy0, w: dw, h: dy1 - dy0, d: door },
      cable: { at: [bx1 - 2, by1 - 46], dir: 1 },
    },
    back: (
      <>
        <Feet x0={bx0} x1={bx1} y1={by1} />
        <Shape d={rbox(bx0, by0, m.w, m.h, 10)} fill={m.body} hatch={m.shade ? undefined : hatch(bx1 - 13, by0 + 9, 10, m.h - 20, 6)} />
        {m.shade && <Hatch d={hatch(bx1 - 13, by0 + 9, 10, m.h - 20, 6)} colour={m.shade} />}
        <Shape d={rbox(bx0 + 13, by1 - 12, m.w - 26, 6, 3)} fill={ctx.accent} />

        {/* screen and status lamp */}
        <Screen ctx={ctx} x={bx0 + 15} y={by0 + 11} w={50} h={20} />
        <Lamp ctx={ctx} x={bx1 - 28} y={by0 + 21} />

        <Shape d={door} fill={glassOf(ctx)} slip={false} />
      </>
    ),
    inside: (
      <>
        <ChamberLight ctx={ctx} x={dx0} y={dy0} w={dw} h={dy1 - dy0} />
        <Ink d={line(rodL, rail, rodL, dy1, 0.1) + line(rodR, rail, rodR, dy1, 0.1)} w={2.4} o={0.5} />
      </>
    ),
    bed: (
      <>
        <Shape d={rbox(rodL - 6, -2, 13, 13, 3)} fill={MK.drop} slip={false} w={1.6} />
        <Shape d={rbox(rodR - 7, -2, 13, 13, 3)} fill={MK.drop} slip={false} w={1.6} />
        <Shape d={rbox(dx0 + 20, 0, dw - 40, 7, 2)} fill={MK.pencil} slip={false} />
      </>
    ),
    gantry: <Tube d={line(dx0 - 4, rail, dx1 + 4, rail, 0.15)} c={MK.drop} w={4} />,
    glass: <WindowGlint ctx={ctx} x={dx0} y={dy0} />,
    front: <Ink d={door} />,
  };
}

export const bambuH2: Base = (ctx) => bambu(ctx, H2);
export const bambuP2: Base = (ctx) => bambu(ctx, P2);
