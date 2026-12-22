import { Hatch, Ink, MK, Shape, blob, hatch, line, rbox, ring } from "@client/ui/scene/ink";

import { CX, FEET, FLOOR, Feet, Lamp, Screen, TIP, Extrusion } from "../common";
import type { Base } from "../types";

/*
 * An open bed-slinger (an Ender-3, and stand-in for the MK4 and the A1): a
 * low base with the bed on it, two uprights, a beam across them carrying
 * the head, and the control box with its knob at the front right. The bed
 * stays put; the beam and the head climb as the print grows.
 */

const BX0 = 72;
const BX1 = 262;
const BY1 = FLOOR - 5;
const BY0 = BY1 - 28;
/** The uprights. */
const UL = 88;
const UR = 238;
const UW = 10;
/** The top bar. */
const TY = 38;
/** The bed's top. */
const BED = 214;
/** Where the beam sits when it is not printing. */
const HOME = 132;

export const ender: Base = (ctx) => {
  const rail = ctx.busy || ctx.done ? BED - ctx.shown - TIP : HOME;
  return {
    anchors: {
      span: { x0: BX0, x1: 300, y0: TY, y1: BY1 },
      top: { x0: UL - 4, x1: UR + UW + 4, y: TY + 2 },
      left: [UL - 4, TY + 24],
      right: [UR + UW + 4, TY + 24],
      feed: { left: [UL + 24, TY], right: [UR - 14, TY] },
      rail: { y: rail, home: HOME, x0: UL + UW + 2, x1: UR - 2, cx: CX, head: 40, pace: 1.2, shape: "fan" },
      bed: { cx: CX, y: BED, w: 160 },
      chamber: null,
      cable: { at: [BX0 + 2, BY0 + 12], dir: -1 },
    },
    back: (
      <>
        <Feet x0={BX0} x1={BX1} y1={BY1} inset={8} w={26} />

        {/* the uprights and the bar across their tops, the Z screw beside the left one */}
        <Extrusion x={UL} y={TY + 6} w={UW} h={BY0 - TY - 4} />
        <Extrusion x={UR} y={TY + 6} w={UW} h={BY0 - TY - 4} />
        <Ink d={line(UL + UW + 6, TY + 16, UL + UW + 6, BY0 - 24, 0.05)} w={1.6} o={0.55} />
        <Extrusion x={UL - 6} y={TY} w={UR + UW - UL + 12} h={10} />

        {/* the base, and the Z motor at the foot of the left upright */}
        <Shape d={rbox(BX0, BY0, BX1 - BX0, BY1 - BY0, 4)} fill={MK.pencil} slip={false} />
        <Hatch d={hatch(BX1 - 34, BY0 + 4, 28, BY1 - BY0 - 8, 5)} colour="#0d0b1f" />
        <Ink d={line(BX0 + 10, BY0 + 14, BX1 - 40, BY0 + 14, 0.2)} w={1.4} o={0.35} />
        <Shape d={rbox(UL - 6, BY0 - 26, 26, 24, 3)} fill={FEET} slip={false} w={1.8} />
        <Hatch d={line(UL - 2, BY0 - 18, UL + 16, BY0 - 18, 0) + line(UL - 2, BY0 - 11, UL + 16, BY0 - 11, 0)} colour={MK.drop} w={1.4} />

        {/* the control box at the front right: screen, knob and lamp */}
        <Shape d={rbox(BX1 - 4, BY0 - 32, 42, BY1 - BY0 + 32, 5)} fill={MK.pencil} slip={false} />
        <Screen ctx={ctx} x={BX1 + 2} y={BY0 - 26} w={30} h={20} />
        <Shape d={blob(BX1 + 26, BY0 + 10, 8, 8, 0.03, 9)} ink={ring(BX1 + 26, BY0 + 10, 8, 8, 0.03, 9)} fill={ctx.accent} slip={false} w={1.8} />
        <Ink d={line(BX1 + 26, BY0 + 4, BX1 + 26, BY0 + 8, 0)} w={1.5} />
        <Lamp ctx={ctx} x={BX1 + 7} y={BY0 + 10} r={4} />
      </>
    ),
    bed: (
      <>
        {/* the carriage and its wheels, the hot plate, the sheet and its clips */}
        <Shape d={rbox(CX - 52, 10, 104, 6, 2)} fill={MK.drop} slip={false} w={1.6} />
        <Shape d={blob(CX - 38, 15, 3.5, 3.5)} fill={FEET} slip={false} w={1.4} />
        <Shape d={blob(CX + 38, 15, 3.5, 3.5)} fill={FEET} slip={false} w={1.4} />
        <Shape d={rbox(CX - 84, 4, 168, 8, 2)} fill={MK.pencil} slip={false} />
        <Shape d={rbox(CX - 80, 0, 160, 5, 1.5)} fill={MK.drop} slip={false} w={1.7} />
        <Shape d={rbox(CX - 82, -3, 11, 10, 2)} fill={ctx.accent} slip={false} w={1.6} />
        <Shape d={rbox(CX + 71, -3, 11, 10, 2)} fill={ctx.accent} slip={false} w={1.6} />
      </>
    ),
    gantry: (
      <>
        <Extrusion x={UL} y={HOME - 5} w={UR + UW - UL} h={10} />
        {/* the carriages that ride the uprights, with their wheels; the X motor on the left */}
        {[UL - 7, UR - 7].map((x) => (
          <g key={x}>
            <Shape d={rbox(x, HOME - 15, UW + 14, 30, 3)} fill={MK.drop} slip={false} w={1.8} />
            <Shape d={blob(x + 12, HOME - 9, 2.6, 2.6)} fill={FEET} slip={false} w={1.2} />
            <Shape d={blob(x + 12, HOME + 9, 2.6, 2.6)} fill={FEET} slip={false} w={1.2} />
          </g>
        ))}
        <Shape d={rbox(UL + UW + 6, HOME - 11, 20, 20, 3)} fill={FEET} slip={false} w={1.7} />
      </>
    ),
  };
};
