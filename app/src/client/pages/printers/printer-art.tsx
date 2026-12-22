import { useId } from "react";

import { Glint, Hatch, INK_CSS, Ink, InkScope, MK, Shape, Tube, arc, blob, dashes, hash, hatch, line, poly, rbox, ring, smooth, zed, type Pt } from "@client/ui/scene/ink";
import { WOBBLE_URL, useWobble } from "@client/ui/wobble";
import type { PrinterId } from "@shared/geometry/printers";
import type { AmsTray } from "@shared/printer-state";

import type { Doing } from "./words";

/*
 * A printer as a marker doodle, front on, with its filament box on top, in
 * the same hand as the background scenes: ink lines that boil a little,
 * marker fills that sit a hair off the line, pencil hatching in the shade.
 * The bed sinks as the print grows, as on the real machines, and the head
 * only runs while it prints. Both machines share one canvas, so the H2C
 * stands taller than the P2S.
 *
 * The canvas is 336 × 260, drawn at 3/4 size on small screens and full size
 * from `lg`, the same footprint as the pixel printers it replaces.
 *
 * Everything but the filament follows the theme (the kit's MK colours): the
 * H2C stays the pale machine and the P2S the dark one in every theme. Only
 * the screen and the shade on the P2S stay fixed, as the darkest darks.
 */

const W = 336;
const H = 260;
const CX = W / 2;
/** Where the feet stand: a hair past the bottom, onto the floor line drawn under the canvas. */
const FLOOR = H + 1;

type Model = {
  w: number;
  h: number;
  body: string;
  /** Hatching on the shaded side: ink is too faint on a dark body. */
  shade?: string;
  trim: string;
  head: number;
  nozzles: number[];
  /** Seconds for one pass of the head, so two printers side by side keep their own time. */
  pace: number;
};

const MODELS: Record<PrinterId, Model> = {
  H2C: { w: 256, h: 196, body: MK.pale, trim: MK.orange, head: 52, nozzles: [-12, 12], pace: 1.6 },
  P2S: { w: 200, h: 172, body: MK.pencil, shade: "#0d0b1f", trim: MK.yellow, head: 40, nozzles: [0], pace: 1.25 },
};

/** Rubber feet: always the darkest thing on the machine. */
const FEET = "color-mix(in srgb, var(--sc-pencil) 50%, black)";
/** A lamp that is off. */
const DIM = "color-mix(in srgb, var(--color-faint) 60%, var(--color-rule))";
const LAMP: Record<Doing, string> = {
  printing: MK.orange,
  paused: MK.violet,
  trouble: MK.oops,
  idle: MK.mint,
  finished: MK.mint,
  connecting: MK.sky,
  asleep: DIM,
  unknown: DIM,
};

const SLIP: Pt = [1.8, 1.4];

/** The head runs this far either side of the print. */
const RUN = 22;

const CSS = `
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

const isHex = (c: string | null | undefined): c is string => Boolean(c && /^#[0-9a-f]{6}$/i.test(c));

export type Spool = {
  colour: string | null;
  /** 0 to 100, when the printer knows. */ remain: number | null;
};

/** Four slots for the box on top: the unit being printed from, or the first one. Blank spools when nobody knows. */
export function slotsOf(trays: AmsTray[] | undefined, using: AmsTray | undefined): Array<Spool | null> {
  if (!trays?.length) return Array.from({ length: 4 }, () => ({ colour: null, remain: null }));
  const unit = (using ?? trays.find((t) => t.unit >= 0) ?? trays[0]!).unit;
  const mine = trays.filter((t) => t.unit === unit);
  return Array.from({ length: 4 }, (_, i) => (mine[i]?.type ? { colour: mine[i]!.colour, remain: mine[i]!.remain } : null));
}

/* ---------- the print: a little boat, everyone's first ---------- */

const BOAT_S = 24;
/** Keel to the top of the funnel. */
const BOAT_H = BOAT_S * 1.85;

/** The boat with its keel on y 0, centred on cx, with its layer lines showing. */
function Boat({ cx, c }: { cx: number; c: string }) {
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

/* ---------- the filament box ---------- */

const SPOOL_R = 15;
const HUB_R = 5.5;
/** The widest the wound filament gets, inside the rims. */
const WOUND_R = 13.2;

/** One slot, seen face on: the rim, the filament wound as thick as what is left, the hub. Empty slots are a dashed ring. */
function Slot({ cx, cy, spool, turning }: { cx: number; cy: number; spool: Spool | null; turning: boolean }) {
  if (!spool) return <path d={ring(cx, cy, SPOOL_R - 1.5, SPOOL_R - 1.5, 0.03, 10)} className="ppsc-l" style={{ strokeWidth: 1.6, strokeDasharray: "3.5 4.5", opacity: 0.4 }} />;
  const fill = isHex(spool.colour) ? spool.colour : MK.drop;
  const left = Math.max(0, Math.min(100, spool.remain ?? 80)) / 100;
  // By area, so a spool half used looks half used.
  const wound = Math.sqrt(HUB_R * HUB_R + (WOUND_R * WOUND_R - HUB_R * HUB_R) * left);
  return (
    <>
      <Shape d={blob(cx, cy, SPOOL_R, SPOOL_R, 0.02, 10)} ink={ring(cx, cy, SPOOL_R, SPOOL_R, 0.02, 10)} fill="var(--color-well)" slip={false} w={1.8} />
      {wound > HUB_R + 0.8 && (
        <>
          <Shape d={blob(cx, cy, wound, wound, 0.03, 9)} fill={fill} w={1.3} />
          <Hatch d={arc(cx, cy, wound * 0.68, wound * 0.68, 15, 95)} w={1.1} />
        </>
      )}
      <g className={turning ? "ppa-spin" : undefined} style={turning ? { transformOrigin: `${cx}px ${cy}px` } : undefined}>
        <Shape d={blob(cx, cy, HUB_R, HUB_R, 0.03, 7)} slip={false} w={1.4} />
        <Ink d={line(cx, cy - 1, cx, cy - HUB_R + 1.4, 0)} w={1.4} />
      </g>
      <Glint d={arc(cx, cy, SPOOL_R - 3, SPOOL_R - 3, 200, 245)} w={1.8} />
    </>
  );
}

/** Three Zs drifting up to the right from x, y, each fading in and away in turn. Spread out, they still read as asleep when nothing moves. */
function Zzz({ x, y }: { x: number; y: number }) {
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

/* ---------- the machine ---------- */

export function PrinterArt({
  bed,
  doing,
  on,
  percent,
  thread,
  slots,
  unplugged,
  className = "",
}: {
  bed: PrinterId;
  doing: Doing;
  /** Answering, so its screen and chamber light are on. */
  on: boolean;
  percent: number;
  /** Colour of the filament being printed. */
  thread: string | null;
  slots: Array<Spool | null>;
  /** Not set up: its network cable lies on the bench. */
  unplugged?: boolean;
  className?: string;
}) {
  useWobble();
  const id = `ppa${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const m = MODELS[bed];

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
  const lit = on || doing === "printing" || doing === "paused" || doing === "finished";
  const glass = lit ? "var(--color-flame-wash)" : "var(--color-rule)";

  // The gantry, the nozzle's tip, and the rods the bed rides on.
  const rail = dy0 + 20;
  const tip = rail + 24;
  const rodL = dx0 + 14;
  const rodR = dx1 - 14;

  // How much of the boat is printed. The bed sinks so its top layer is always at the nozzle.
  const printing = doing === "printing";
  const busy = printing || doing === "paused";
  const done = doing === "finished";
  const shown = done ? BOAT_H + 4 : busy ? Math.max(3, (Math.max(0, Math.min(100, percent)) / 100) * BOAT_H) : 0;
  const bedY = done || busy ? tip + shown : dy1 - 16;
  const colour = isHex(thread) ? thread : MK.orange;

  // The head: over the print while it works, parked at the side otherwise.
  const headX = busy ? CX : dx1 - m.head / 2 - 20;

  // The filament box.
  const ax0 = CX - 80;
  const at = by0 - 46;
  let turned = false;

  const lamp = LAMP[doing];
  const screen = doing === "trouble" ? MK.pink : MK.mint;

  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${W} ${H}`}
      className={`ppsc ppsc-spot ppsc-live block h-[195px] w-[252px] flex-none overflow-visible lg:h-[260px] lg:w-[336px] ${className}`}
    >
      <style>{INK_CSS + CSS}</style>
      <defs>
        <clipPath id={`${id}-door`}>
          <path d={door} />
        </clipPath>
        {/* Only what is below the nozzle has been printed. */}
        <clipPath id={`${id}-cut`}>
          <rect x={dx0} y={tip} width={dw} height={dy1 - tip + 8} />
        </clipPath>
        <radialGradient id={`${id}-light`} cx="0.5" cy="0" r="0.75">
          <stop offset="0" stopColor={MK.yellow} stopOpacity="0.7" />
          <stop offset="0.55" stopColor={MK.orange} stopOpacity="0.14" />
          <stop offset="1" stopColor={MK.orange} stopOpacity="0" />
        </radialGradient>
      </defs>

      <InkScope id={id} slip={SLIP}>
        {/* a shadow scribbled on the floor */}
        <Hatch d={dashes(bx0 + 2, bx1 - 2, FLOOR + 4, 2, 3.5)} />

        <g filter={WOBBLE_URL}>
          {/* feet */}
          <Shape d={rbox(bx0 + 14, by1 - 3, 30, FLOOR - by1 + 3, 2)} fill={FEET} slip={false} />
          <Shape d={rbox(bx1 - 44, by1 - 3, 30, FLOOR - by1 + 3, 2)} fill={FEET} slip={false} />

          {/* the filament box on top: a clear lid over four spools, on its base */}
          <Shape d={rbox(ax0 - 3, at + 31, 166, 17, 4)} fill={MK.pencil} />
          <Shape d={rbox(ax0, at, 160, 37, 8)} fill="var(--color-link-wash)" />
          {slots.slice(0, 4).map((spool, i) => {
            const turning = printing && !turned && !!spool && isHex(spool.colour) && spool.colour.toLowerCase() === colour.toLowerCase();
            if (turning) turned = true;
            return <Slot key={i} cx={ax0 + 20 + i * 40} cy={at + 18} spool={spool} turning={turning} />;
          })}
          <Hatch d={[0, 1, 2, 3, 4, 5].map((i) => line(ax0 + 26 + i * 22, at + 40, ax0 + 36 + i * 22, at + 40, 0)).join("")} colour={MK.drop} w={2} />

          {/* body */}
          <Shape d={rbox(bx0, by0, m.w, m.h, 10)} fill={m.body} hatch={m.shade ? undefined : hatch(bx1 - 13, by0 + 9, 10, m.h - 20, 6)} />
          {m.shade && <Hatch d={hatch(bx1 - 13, by0 + 9, 10, m.h - 20, 6)} colour={m.shade} />}
          <Shape d={rbox(bx0 + 13, by1 - 12, m.w - 26, 6, 3)} fill={m.trim} />

          {/* screen and status lamp */}
          <Shape d={rbox(bx0 + 15, by0 + 11, 50, 20, 4)} fill="#2a2648" slip={false} />
          {lit && <path d={line(bx0 + 22, by0 + 18, bx0 + 46, by0 + 18, 0.2) + line(bx0 + 22, by0 + 24.5, bx0 + 34, by0 + 24.5, 0.2)} fill="none" stroke={screen} strokeWidth={2.6} strokeLinecap="round" />}
          <g className={printing || doing === "connecting" ? "ppa-blink" : undefined}>
            {lamp !== DIM && <circle cx={bx1 - 28} cy={by0 + 21} r={12} fill={lamp} opacity={0.3} />}
            <Shape d={blob(bx1 - 28, by0 + 21, 6.5, 6.5)} fill={lamp} slip={false} w={1.8} />
          </g>

          {/* the door, and what is inside */}
          <Shape d={door} fill={glass} slip={false} />
          <g clipPath={`url(#${id}-door)`}>
            {lit && <ellipse cx={CX} cy={dy0} rx={dw * 0.62} ry={(dy1 - dy0) * 0.95} fill={`url(#${id}-light)`} className={printing ? "ppa-breathe" : undefined} />}
            <Ink d={line(rodL, rail, rodL, dy1, 0.1) + line(rodR, rail, rodR, dy1, 0.1)} w={2.4} o={0.5} />

            <g className="ppa-bed" style={{ transform: `translateY(${bedY}px)` }}>
              <Shape d={rbox(rodL - 6, -2, 13, 13, 3)} fill={MK.drop} slip={false} w={1.6} />
              <Shape d={rbox(rodR - 7, -2, 13, 13, 3)} fill={MK.drop} slip={false} w={1.6} />
              <Shape d={rbox(dx0 + 20, 0, dw - 40, 7, 2)} fill={MK.pencil} slip={false} />
            </g>
            {shown > 0 && (
              <g clipPath={`url(#${id}-cut)`}>
                <g className="ppa-bed" style={{ transform: `translateY(${bedY}px)` }}>
                  <Boat cx={CX} c={colour} />
                </g>
              </g>
            )}

            <Tube d={line(dx0 - 4, rail, dx1 + 4, rail, 0.15)} c={MK.drop} w={4} />
            <g className="ppa-park" style={{ transform: `translateX(${headX}px)` }}>
              <g className={printing ? "ppa-head" : undefined} style={printing ? { animationDuration: `${m.pace}s`, animationDelay: `${-m.pace / 2}s` } : undefined}>
                {m.nozzles.map((n) => (
                  <g key={n}>
                    <Shape
                      d={poly([
                        [n - 5, rail + 13],
                        [n + 5, rail + 13],
                        [n + 3, rail + 22],
                        [n - 3, rail + 22],
                      ])}
                      fill={MK.drop}
                      slip={false}
                      w={1.6}
                    />
                    {printing && <circle cx={n} cy={rail + 24} r={3.4} fill={MK.yellow} className="ppa-glow" />}
                  </g>
                ))}
                <Shape d={rbox(-m.head / 2, rail - 12, m.head, 27, 5)} fill={m.trim} hatch={hatch(m.head / 2 - 13, rail - 9, 10, 21, 4)} />
                <Ink d={ring(-m.head / 2 + 12, rail + 1.5, 5, 5, 0.03, 8)} w={1.5} />
              </g>
            </g>

            {/* light on the glass */}
            <g opacity={lit ? 0.95 : 0.7}>
              <Glint d={line(dx0 + 11, dy0 + 52, dx0 + 38, dy0 + 15) + line(dx0 + 13, dy0 + 72, dx0 + 25, dy0 + 56)} />
            </g>
          </g>
          <Ink d={door} />

          {/* not set up: its network cable lies unplugged on the bench */}
          {unplugged && (
            <>
              <Tube
                d={smooth([
                  [bx1 - 2, by1 - 46],
                  [bx1 + 9, by1 - 43],
                  [bx1 + 13, by1 - 28],
                  [bx1 + 8, FLOOR - 9],
                  [bx1 + 14, FLOOR - 3],
                  [bx1 + 22, FLOOR - 3.5],
                ])}
                c={MK.sky}
                w={3}
              />
              <Shape d={rbox(bx1 + 22, FLOOR - 10, 13, 9, 2)} fill="var(--color-link-wash)" slip={false} w={1.7} />
              <Ink d={line(bx1 + 26, FLOOR - 11.5, bx1 + 32, FLOOR - 11.5, 0)} w={1.6} />
              <path d={[0, 1, 2].map((i) => line(bx1 + 34.5, FLOOR - 7.5 + i * 2.4, bx1 + 37, FLOOR - 7.5 + i * 2.4, 0)).join("")} fill="none" stroke={MK.yellow} strokeWidth={1.3} strokeLinecap="round" />
            </>
          )}

          {/* offline: it dozes */}
          {doing === "asleep" && <Zzz x={ax0 + 170} y={by0 - 8} />}
        </g>
      </InkScope>
    </svg>
  );
}

/**
 * The floor the printer stands on, drawn along the bottom of its parent:
 * a marker line that lifts now and then, a pale wash under it and a few
 * specks. It keeps its line weight at any width.
 */
export function ArtFloor({ className = "" }: { className?: string }) {
  useWobble();
  const w = 1400;
  let d = "";
  let specks = "";
  for (let x = -10; x < w; ) {
    const end = Math.min(x + 150 + hash(x, 1) * 240, w + 10);
    d += line(x, 1.8 + hash(x, 2) * 0.5, end, 1.8 + hash(end, 2) * 0.5, 0.4);
    specks += line(x + 40, 11, x + 58, 11, 0.3) + line(x + (end - x) * 0.62, 16, x + (end - x) * 0.62 + 11, 16, 0.3);
    x = end + 9 + hash(x, 3) * 14;
  }
  return (
    <svg aria-hidden viewBox={`0 0 ${w} 24`} preserveAspectRatio="xMidYMin slice" className={`pointer-events-none block ${className}`}>
      <rect x={0} y={2} width={w} height={22} fill="color-mix(in srgb, var(--color-rule-2) 60%, var(--color-ground))" />
      <g filter={WOBBLE_URL} fill="none" stroke="var(--color-ink)" strokeLinecap="round">
        <path d={d} strokeWidth={2.25} />
        <path d={specks} strokeWidth={1.3} opacity={0.35} />
      </g>
    </svg>
  );
}
