import { Hatch, Ink, MK, Shape, Tube, blob, hatch, line, rbox, ring } from "@client/ui/scene/ink";

import { CX, ChamberLight, FEET, FLOOR, Feet, Lamp, Screen, TIP, WindowGlint, glassOf, sinking } from "../common";
import type { Base } from "../types";

/*
 * The Prusa CORE One: a dark, boxy enclosure, most of its face one big door
 * in an accent frame with a tall handle, and the screen and knob down at
 * the bottom left. CoreXY, so the bed sinks.
 */

const BW = 212;
const BH = 206;
const BX0 = CX - BW / 2;
const BX1 = CX + BW / 2;
const BY1 = FLOOR - 5;
const BY0 = BY1 - BH;
/** The door's frame, and the glass in it. */
const FX0 = BX0 + 9;
const FX1 = BX1 - 9;
const FY0 = BY0 + 12;
const FY1 = BY1 - 44;
const T = 8;
const GX0 = FX0 + T;
const GX1 = FX1 - T;
const GY0 = FY0 + T;
const GY1 = FY1 - T;
const GW = GX1 - GX0;

export const prusa: Base = (ctx) => {
  const glass = rbox(GX0, GY0, GW, GY1 - GY0, 5);
  const rail = GY0 + 22;
  const tip = rail + TIP;
  const rodL = GX0 + 14;
  const rodR = GX1 - 14;
  return {
    anchors: {
      span: { x0: BX0, x1: BX1, y0: BY0, y1: BY1 },
      top: { x0: BX0, x1: BX1, y: BY0 + 2 },
      left: [BX0, BY0 + 36],
      right: [BX1, BY0 + 36],
      feed: { left: [BX0 + 30, BY0], right: [BX1 - 32, BY0] },
      rail: { y: rail, home: rail, x0: GX0, x1: GX1, cx: CX, head: 40, pace: 1.3, shape: "box" },
      bed: { cx: CX, y: sinking(ctx, tip, GY1 - 16), w: GW },
      chamber: { x: GX0, y: GY0, w: GW, h: GY1 - GY0, d: glass },
      cable: { at: [BX1 - 2, BY1 - 30], dir: 1 },
    },
    back: (
      <>
        <Feet x0={BX0} x1={BX1} y1={BY1} inset={16} />
        <Shape d={rbox(BX0, BY0, BW, BH, 13)} fill={MK.pencil} />
        <Hatch d={hatch(BX1 - 12, BY0 + 12, 8, BH - 24, 6)} colour="#0d0b1f" />
        {/* the lid's seam along the top */}
        <Ink d={line(BX0 + 14, BY0 + 6, BX1 - 14, BY0 + 6, 0.2)} w={1.4} o={0.45} />

        {/* the door: an accent frame round the glass, hinged on the left */}
        <Shape d={rbox(FX0, FY0, FX1 - FX0, FY1 - FY0, 9)} fill={ctx.accent} hatch={hatch(FX1 - T, FY0 + 6, T - 2, FY1 - FY0 - 12, 4)} />
        <Shape d={rbox(FX0 - 4, FY0 + 22, 6, 16, 2)} fill={FEET} slip={false} w={1.5} />
        <Shape d={rbox(FX0 - 4, FY1 - 38, 6, 16, 2)} fill={FEET} slip={false} w={1.5} />
        <Shape d={glass} fill={glassOf(ctx)} slip={false} />

        {/* the strip under the door: screen and knob on the left, the lamp on the right */}
        <Screen ctx={ctx} x={BX0 + 16} y={FY1 + 10} w={46} h={22} />
        <Shape d={blob(BX0 + 78, FY1 + 21, 7.5, 7.5, 0.03, 9)} ink={ring(BX0 + 78, FY1 + 21, 7.5, 7.5, 0.03, 9)} fill={MK.drop} slip={false} w={1.8} />
        <Ink d={line(BX0 + 78, FY1 + 15.5, BX0 + 78, FY1 + 19, 0)} w={1.4} />
        <Lamp ctx={ctx} x={BX1 - 26} y={FY1 + 21} r={5.5} />
      </>
    ),
    inside: (
      <>
        <ChamberLight ctx={ctx} x={GX0} y={GY0} w={GW} h={GY1 - GY0} />
        <Ink d={line(rodL, rail, rodL, GY1, 0.1) + line(rodR, rail, rodR, GY1, 0.1)} w={2.4} o={0.5} />
      </>
    ),
    bed: (
      <>
        <Shape d={rbox(rodL - 6, -2, 13, 13, 3)} fill={MK.drop} slip={false} w={1.6} />
        <Shape d={rbox(rodR - 7, -2, 13, 13, 3)} fill={MK.drop} slip={false} w={1.6} />
        <Shape d={rbox(GX0 + 18, 0, GW - 36, 7, 2)} fill={MK.drop} slip={false} />
      </>
    ),
    gantry: <Tube d={line(GX0 - 4, rail, GX1 + 4, rail, 0.15)} c={MK.drop} w={4} />,
    glass: <WindowGlint ctx={ctx} x={GX0} y={GY0} />,
    front: (
      <>
        <Ink d={glass} />
        {/* the handle, standing proud on the right of the door */}
        <Shape d={rbox(FX1 - 13, (FY0 + FY1) / 2 - 26, 9, 52, 4)} fill={ctx.accent} hatch={line(FX1 - 8.5, (FY0 + FY1) / 2 - 18, FX1 - 8.5, (FY0 + FY1) / 2 + 18, 0)} />
      </>
    ),
  };
};
