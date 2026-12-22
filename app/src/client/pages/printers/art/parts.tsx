import { Glint, Hatch, Ink, MK, Shape, Tube, arc, blob, hatch, line, poly, rbox, ring, smooth, type Pt } from "@client/ui/scene/ink";
import type { AmsTray } from "@shared/printer-state";

import { SCREEN, isHex } from "./common";
import type { Anchors, Ctx, Spool } from "./types";

/*
 * The parts that hang on a base: the head on its gantry, the filament box on
 * top, and spools on the sides. Each lands on the anchors its base gives.
 */

/** Four slots for the box on top: the unit being printed from, or the first one. Blank spools when nobody knows. */
export function slotsOf(trays: AmsTray[] | undefined, using: AmsTray | undefined): Array<Spool | null> {
  if (!trays?.length) return Array.from({ length: 4 }, () => ({ colour: null, remain: null }));
  const unit = (using ?? trays.find((t) => t.unit >= 0) ?? trays[0]!).unit;
  const mine = trays.filter((t) => t.unit === unit);
  return Array.from({ length: 4 }, (_, i) => (mine[i]?.type ? { colour: mine[i]!.colour, remain: mine[i]!.remain } : null));
}

const same = (a: string | null | undefined, b: string) => isHex(a) && a.toLowerCase() === b.toLowerCase();

/* ---------- a spool, face on ---------- */

/** One spool seen face on, r across the rims: the filament wound as thick as what is left, the hub. Empty is a dashed ring. */
export function SpoolFace({ cx, cy, r = 15, spool, turning }: { cx: number; cy: number; r?: number; spool: Spool | null; turning: boolean }) {
  const k = r / 15;
  if (!spool) return <path d={ring(cx, cy, r - 1.5 * k, r - 1.5 * k, 0.03, 10)} className="ppsc-l" style={{ strokeWidth: 1.6, strokeDasharray: "3.5 4.5", opacity: 0.4 }} />;
  const hub = 5.5 * k;
  const most = 13.2 * k;
  const fill = isHex(spool.colour) ? spool.colour : MK.drop;
  const left = Math.max(0, Math.min(100, spool.remain ?? 80)) / 100;
  // By area, so a spool half used looks half used.
  const wound = Math.sqrt(hub * hub + (most * most - hub * hub) * left);
  return (
    <>
      <Shape d={blob(cx, cy, r, r, 0.02, 10)} ink={ring(cx, cy, r, r, 0.02, 10)} fill="var(--color-well)" slip={false} w={1.8} />
      {wound > hub + 0.8 && (
        <>
          <Shape d={blob(cx, cy, wound, wound, 0.03, 9)} fill={fill} w={1.3} />
          <Hatch d={arc(cx, cy, wound * 0.68, wound * 0.68, 15, 95)} w={1.1} />
        </>
      )}
      <g className={turning ? "ppa-spin" : undefined} style={turning ? { transformOrigin: `${cx}px ${cy}px` } : undefined}>
        <Shape d={blob(cx, cy, hub, hub, 0.03, 7)} slip={false} w={1.4} />
        <Ink d={line(cx, cy - 1, cx, cy - hub + 1.4, 0)} w={1.4} />
      </g>
      <Glint d={arc(cx, cy, r - 3 * k, r - 3 * k, 200, 245)} w={1.8} />
    </>
  );
}

/* ---------- the filament box on top ---------- */

/** A clear lid over four spools, on its base, sitting on the top anchor. The spool being printed from turns. */
export function Ams({ ctx, top, slots }: { ctx: Ctx; top: Anchors["top"]; slots: Array<Spool | null> }) {
  const ax0 = (top.x0 + top.x1) / 2 - 80;
  const at = top.y - 46;
  let turned = false;
  return (
    <>
      <Shape d={rbox(ax0 - 3, at + 31, 166, 17, 4)} fill={MK.pencil} />
      <Shape d={rbox(ax0, at, 160, 37, 8)} fill="var(--color-link-wash)" />
      {slots.slice(0, 4).map((spool, i) => {
        const turning = ctx.printing && !turned && !!spool && same(spool.colour, ctx.thread);
        if (turning) turned = true;
        return <SpoolFace key={i} cx={ax0 + 20 + i * 40} cy={at + 18} spool={spool} turning={turning} />;
      })}
      <Hatch d={[0, 1, 2, 3, 4, 5].map((i) => line(ax0 + 26 + i * 22, at + 40, ax0 + 36 + i * 22, at + 40, 0)).join("")} colour={MK.drop} w={2} />
    </>
  );
}

/* ---------- the head ---------- */

/**
 * The head on the gantry, drawn at the rail's home line: over the print
 * while it works, parked at the side otherwise, running side to side only
 * while it prints. A dual head draws two nozzles side by side.
 */
export function Extruder({ ctx, rail }: { ctx: Ctx; rail: Anchors["rail"] }) {
  const dual = ctx.look.extruders === 2;
  const head = dual ? Math.max(rail.head, 50) : rail.head;
  const nozzles = dual ? [-12, 12] : [0];
  const x = ctx.busy ? rail.cx : rail.x1 - head / 2 - 20;
  const y = rail.home;
  const h2 = head / 2;
  return (
    <g className="ppa-park" style={{ transform: `translateX(${x}px)` }}>
      <g className={ctx.printing ? "ppa-head" : undefined} style={ctx.printing ? { animationDuration: `${rail.pace}s`, animationDelay: `${-rail.pace / 2}s` } : undefined}>
        {nozzles.map((n) => (
          <g key={n}>
            <Shape
              d={poly([
                [n - 5, y + 13],
                [n + 5, y + 13],
                [n + 3, y + 22],
                [n - 3, y + 22],
              ])}
              fill={MK.drop}
              slip={false}
              w={1.6}
            />
            {ctx.printing && <circle cx={n} cy={y + 24} r={3.4} fill={MK.yellow} className="ppa-glow" />}
          </g>
        ))}
        {rail.shape === "box" && (
          <>
            <Shape d={rbox(-h2, y - 12, head, 27, 5)} fill={ctx.accent} hatch={hatch(h2 - 13, y - 9, 10, 21, 4)} />
            <Ink d={ring(-h2 + 12, y + 1.5, 5, 5, 0.03, 8)} w={1.5} />
          </>
        )}
        {rail.shape === "burner" && (
          <>
            {/* the motor on top, then the shroud tapering to the nozzle, with its lit face */}
            <Shape d={rbox(-h2 + 6, y - 23, head - 12, 11, 2)} fill={MK.pencil} slip={false} w={1.8} />
            <Shape
              d={poly([
                [-h2, y - 14],
                [h2, y - 14],
                [h2 - 2, y + 8],
                [h2 - 9, y + 15],
                [-h2 + 9, y + 15],
                [-h2 + 2, y + 8],
              ])}
              fill={ctx.accent}
              hatch={hatch(h2 - 11, y - 11, 8, 20, 4)}
            />
            <Shape
              d={poly([
                [-7, y - 8],
                [7, y - 8],
                [4.5, y + 5],
                [-4.5, y + 5],
              ])}
              fill={SCREEN}
              slip={false}
              w={1.6}
            />
            {ctx.lit && (
              <>
                <circle cx={-2.6} cy={y - 3.5} r={1.7} fill="#fff" />
                <circle cx={2.6} cy={y - 3.5} r={1.7} fill="#fff" />
                <circle cx={0} cy={y + 1.5} r={1.7} fill={MK.sky} />
              </>
            )}
          </>
        )}
        {rail.shape === "fan" && (
          <>
            {/* fins above, then the shroud with its fan */}
            <Shape d={rbox(-h2 + 4, y - 20, head - 8, 10, 2)} fill={MK.drop} hatch={[1, 2, 3, 4].map((i) => line(-h2 + 4 + (i * (head - 8)) / 5, y - 18, -h2 + 4 + (i * (head - 8)) / 5, y - 12, 0)).join("")} slip={false} w={1.7} />
            <Shape d={rbox(-h2, y - 12, head, 27, 4)} fill={ctx.accent} hatch={hatch(h2 - 10, y - 9, 7, 21, 4)} />
            <Shape d={blob(-3, y + 1.5, 8, 8, 0.03, 9)} fill={MK.pencil} slip={false} w={1.6} />
            <Ink d={line(-8, y + 1.5, 2, y + 1.5, 0) + line(-3, y - 3.5, -3, y + 6.5, 0)} w={1.3} />
          </>
        )}
      </g>
    </g>
  );
}

/* ---------- spools on the sides ---------- */

/** A PTFE tube: milky, with the filament showing through. */
function Ptfe({ d, c }: { d: string; c: string }) {
  return (
    <>
      <Tube d={d} c="var(--color-card)" w={3.6} />
      <path d={d} fill="none" stroke={c} strokeWidth={1.5} strokeLinecap="round" opacity={0.9} />
    </>
  );
}

/** A peg off the side of the body at the hook, out to a spool's hub. */
function Peg({ from: [hx, hy], to: [cx, cy] }: { from: Pt; to: Pt }) {
  const dir = cx > hx ? 1 : -1;
  return (
    <>
      <Shape d={rbox(hx - (dir === 1 ? 3 : 5), hy - 6, 8, 12, 2)} fill={MK.pencil} slip={false} w={1.7} />
      <Tube d={line(hx, hy, cx, cy, 0.1)} c={MK.pencil} w={3} />
    </>
  );
}

const SIDE_R = 21;

/** One spool on a holder off the right side, its tube curving into the top. Its own colour, or a blank one. */
export function SideSpool({ ctx, a }: { ctx: Ctx; a: Anchors }) {
  const [hx, hy] = a.right;
  const R = SIDE_R;
  const cx = hx + 8 + R;
  const cy = hy + 2;
  const spool = ctx.spools[0] ?? { colour: null, remain: null };
  const core = isHex(spool.colour) ? spool.colour : ctx.thread;
  const [fx, fy] = a.feed.right;
  return (
    <>
      <Peg from={[hx, hy]} to={[cx, cy]} />
      <SpoolFace cx={cx} cy={cy} r={R} spool={spool} turning={ctx.printing} />
      <Ptfe
        d={smooth([
          [cx - 7, cy - R + 2],
          [cx - 9, Math.min(fy, cy - R) - 14],
          [fx + 14, fy - 17],
          [fx, fy + 1],
        ])}
        c={core}
      />
    </>
  );
}

const FOUR_R = 17;

/** Two spools each side, stacked, each with its tube into the top: the Snapmaker U1. The one being printed from turns. */
export function FourSpools({ ctx, a }: { ctx: Ctx; a: Anchors }) {
  const R = FOUR_R;
  const gap = 2 * R + 14;
  const spools = Array.from({ length: 4 }, (_, i) => ctx.spools[i] ?? { colour: null, remain: null });
  const active = ctx.printing ? Math.max(0, spools.findIndex((s) => same(s?.colour, ctx.thread))) : -1;
  const side = (dir: 1 | -1, first: number) => {
    const [hx, hy] = dir === 1 ? a.right : a.left;
    const [fx, fy] = dir === 1 ? a.feed.right : a.feed.left;
    const cx = hx + dir * (8 + R);
    const cy0 = hy + 2;
    const cy1 = cy0 + gap;
    const sp0 = spools[first] ?? null;
    const sp1 = spools[first + 1] ?? null;
    const core = (s: Spool | null) => (isHex(s?.colour) ? s.colour : MK.drop);
    return (
      <g key={dir}>
        <Peg from={[hx, hy]} to={[cx, cy0]} />
        <Peg from={[hx, hy + gap]} to={[cx, cy1]} />
        <SpoolFace cx={cx} cy={cy0} r={R} spool={sp0} turning={active === first} />
        <SpoolFace cx={cx} cy={cy1} r={R} spool={sp1} turning={active === first + 1} />
        {/* the upper spool's tube goes straight up and in; the lower one's round the outside and over it */}
        <Ptfe
          d={smooth([
            [cx - dir * 5, cy0 - R + 2],
            [cx - dir * 7, fy - 12],
            [fx + dir * 16, fy - 15],
            [fx + dir * 5, fy + 1],
          ])}
          c={core(sp0)}
        />
        <Ptfe
          d={smooth([
            [cx + dir * (R - 4), cy1 - 10],
            [cx + dir * (R + 5), cy0 + 2],
            [cx + dir * (R + 2), fy - 14],
            [cx - dir * 10, fy - 27],
            [fx - dir * 2, fy - 22],
            [fx - dir * 6, fy + 1],
          ])}
          c={core(sp1)}
        />
      </g>
    );
  };
  return (
    <>
      {side(-1, 0)}
      {side(1, 2)}
    </>
  );
}
