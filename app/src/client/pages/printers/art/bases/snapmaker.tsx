import { Ink, MK, Shape, Tube, hatch, line, poly, rbox } from "@client/ui/scene/ink";

import { CX, ChamberLight, FLOOR, Feet, Lamp, Screen, TIP, WindowGlint, glassOf, isHex, sinking } from "../common";
import type { Base, Ctx } from "../types";

/*
 * The Snapmaker U1 (and the J1): a pale, rounded enclosure that is mostly
 * window, ringed in the accent. The U1 changes tools, so its four heads
 * wait in a row of docks along the top; the one printing has left its dock
 * for the gantry.
 */

const BW = 214;
const BH = 198;
const BX0 = CX - BW / 2;
const BX1 = CX + BW / 2;
const BY1 = FLOOR - 5;
const BY0 = BY1 - BH;
const WX0 = BX0 + 15;
const WX1 = BX1 - 15;
const WY0 = BY0 + 15;
const WY1 = BY1 - 42;
const WW = WX1 - WX0;
const DOCK = WY0 + 8;

/** The four docked heads, each banded in its spool's colour; the dock of the head on the gantry is empty. */
function Docks({ ctx }: { ctx: Ctx }) {
  const away = ctx.busy ? Math.max(0, ctx.spools.findIndex((s) => isHex(s?.colour) && s.colour.toLowerCase() === ctx.thread.toLowerCase())) : -1;
  return (
    <>
      <Tube d={line(WX0 - 4, DOCK, WX1 + 4, DOCK, 0.1)} c={MK.drop} w={3} />
      {[0, 1, 2, 3].map((i) => {
        const x = CX + (i - 1.5) * 40;
        if (i === away) return <path key={i} d={rbox(x - 11, DOCK + 2, 22, 18, 4)} className="ppsc-l" style={{ strokeWidth: 1.5, strokeDasharray: "3 4", opacity: 0.45 }} />;
        const c = ctx.spools[i]?.colour;
        return (
          <g key={i}>
            <Shape
              d={poly([
                [x - 3, DOCK + 19],
                [x + 3, DOCK + 19],
                [x + 2, DOCK + 25],
                [x - 2, DOCK + 25],
              ])}
              fill={MK.drop}
              slip={false}
              w={1.4}
            />
            <Shape d={rbox(x - 11, DOCK + 2, 22, 18, 4)} fill={MK.pale} slip={false} w={1.8} />
            <Shape d={rbox(x - 7, DOCK + 7, 14, 5, 2)} fill={isHex(c) ? c : MK.drop} slip={false} w={1.3} />
          </g>
        );
      })}
    </>
  );
}

export const snapmaker: Base = (ctx) => {
  const changer = ctx.look.extruders === 1;
  const pane = rbox(WX0, WY0, WW, WY1 - WY0, 14);
  const rail = WY0 + (changer ? 48 : 26);
  const tip = rail + TIP;
  const rodL = WX0 + 14;
  const rodR = WX1 - 14;
  return {
    anchors: {
      span: { x0: BX0, x1: BX1, y0: BY0, y1: BY1 },
      top: { x0: BX0, x1: BX1, y: BY0 + 3 },
      left: [BX0, BY0 + 36],
      right: [BX1, BY0 + 36],
      feed: { left: [BX0 + 42, BY0 + 1], right: [BX1 - 42, BY0 + 1] },
      rail: { y: rail, home: rail, x0: WX0, x1: WX1, cx: CX, head: 36, pace: 1.15, shape: "box" },
      bed: { cx: CX, y: sinking(ctx, tip, WY1 - 16), w: WW },
      chamber: { x: WX0, y: WY0, w: WW, h: WY1 - WY0, d: pane },
      cable: { at: [BX1 - 3, BY1 - 26], dir: 1 },
    },
    back: (
      <>
        <Feet x0={BX0} x1={BX1} y1={BY1} inset={20} w={28} />
        <Shape d={rbox(BX0, BY0, BW, BH, 24)} fill={MK.pale} hatch={hatch(BX1 - 11, BY0 + 18, 8, BH - 36, 6)} />
        {/* the accent ring round the window */}
        <Shape d={rbox(WX0 - 5, WY0 - 5, WW + 10, WY1 - WY0 + 10, 17)} fill={ctx.accent} slip={false} />
        <Shape d={pane} fill={glassOf(ctx)} slip={false} />

        {/* the strip under the window: lamp on the left, the screen on the right */}
        <Lamp ctx={ctx} x={BX0 + 30} y={WY1 + 22} r={5.5} />
        <Ink d={line(BX0 + 46, WY1 + 22, BX0 + 92, WY1 + 22, 0.3)} w={1.6} o={0.4} />
        <Screen ctx={ctx} x={BX1 - 78} y={WY1 + 11} w={46} h={21} />
      </>
    ),
    inside: (
      <>
        <ChamberLight ctx={ctx} x={WX0} y={WY0} w={WW} h={WY1 - WY0} />
        <Ink d={line(rodL, rail, rodL, WY1, 0.1) + line(rodR, rail, rodR, WY1, 0.1)} w={2.4} o={0.5} />
        {changer && <Docks ctx={ctx} />}
      </>
    ),
    bed: (
      <>
        <Shape d={rbox(rodL - 6, -2, 13, 13, 3)} fill={MK.drop} slip={false} w={1.6} />
        <Shape d={rbox(rodR - 7, -2, 13, 13, 3)} fill={MK.drop} slip={false} w={1.6} />
        <Shape d={rbox(WX0 + 20, 0, WW - 40, 7, 2)} fill={MK.pencil} slip={false} />
      </>
    ),
    gantry: <Tube d={line(WX0 - 4, rail, WX1 + 4, rail, 0.15)} c={MK.drop} w={4} />,
    glass: <WindowGlint ctx={ctx} x={WX0} y={WY0 + (changer ? 30 : 0)} />,
    front: <Ink d={pane} />,
  };
};
