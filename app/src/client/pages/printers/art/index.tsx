import { useId } from "react";

import { Hatch, INK_CSS, InkScope, MK, accentCss, dashes, hash, line, type Pt } from "@client/ui/scene/ink";
import { WOBBLE_URL, useWobble } from "@client/ui/wobble";
import type { Accent, PrinterLook } from "@shared/printer-look";

import type { Doing } from "../words";
import { BASES, REF_MM } from "./bases";
import { BOAT_H, Boat, CSS, CX, FLOOR, H, TIP, Unplugged, W, Zzz, isHex } from "./common";
import { Ams, Extruder, FourSpools, SideSpool } from "./parts";
import type { Ctx, Spool } from "./types";

/*
 * A printer as a marker doodle, front on, in the same hand as the background
 * scenes: ink lines that boil a little, marker fills that sit a hair off the
 * line, pencil hatching in the shade.
 *
 * Each printer is one base drawing (a family of machine: a Voron cube, an
 * open bed-slinger, a Bambu box...) plus parts mixed per model (one head or
 * two, a filament box on top, spools on the sides), trimmed in the accent
 * colour the printer was given. The base lays out anchors (top, sides,
 * rail, bed, chamber) and draws itself in layers, so the parts land right
 * and stack between them.
 *
 * On enclosed and CoreXY machines the bed sinks as the print grows; on the
 * bed-slinger the bed stays down and the gantry climbs. The head only runs
 * while it prints.
 *
 * The canvas is 336 × 260, drawn at 3/4 size on small screens and full size
 * from `lg`. Everything but the filament and the accent follows the theme.
 */

export type { Spool } from "./types";
export { slotsOf } from "./parts";

const SLIP: Pt = [1.8, 1.4];

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function PrinterArt({
  look,
  accent,
  bed,
  doing,
  on,
  percent,
  thread,
  slots,
  spools = [],
  unplugged,
  className = "",
}: {
  look: PrinterLook;
  accent: Accent;
  /** The build volume in mm: a bigger one draws the machine a touch bigger (never more than 8% either way). */
  bed?: { width: number; depth: number; height: number };
  doing: Doing;
  /** Answering, so its screen and chamber light are on. */
  on: boolean;
  percent: number;
  /** Colour of the filament being printed. */
  thread: string | null;
  /** The filament box's four slots. */
  slots: Array<Spool | null>;
  /** The spools on the sides. */
  spools?: Array<Spool | null>;
  /** Not set up: its network cable lies on the bench. */
  unplugged?: boolean;
  className?: string;
}) {
  useWobble();
  const id = `ppa${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  const printing = doing === "printing";
  const busy = printing || doing === "paused";
  const done = doing === "finished";
  const ctx: Ctx = {
    id,
    look,
    doing,
    on,
    lit: on || busy || done,
    printing,
    busy,
    done,
    // How much of the boat is printed.
    shown: done ? BOAT_H + 4 : busy ? Math.max(3, (clamp(percent, 0, 100) / 100) * BOAT_H) : 0,
    accent: accentCss(accent),
    thread: isHex(thread) ? thread : MK.orange,
    spools,
  };

  const drawn = BASES[look.base](ctx);
  const a = drawn.anchors;
  const { rail, chamber } = a;
  const tip = rail.y + TIP;

  // A bigger bed draws the machine a touch bigger, standing on the same floor, never off the canvas.
  let k = 1;
  if (bed) {
    k = clamp(Math.cbrt(Math.max(1, bed.width * bed.depth * bed.height)) / REF_MM[look.base], 0.92, 1.08);
    const y0 = Math.min(a.span.y0, look.ams ? a.top.y - 46 : Infinity, look.spools ? Math.min(a.feed.left[1], a.feed.right[1]) - 30 : Infinity);
    const x0 = Math.min(a.span.x0, look.spools === 4 ? a.left[0] - 46 : Infinity);
    const x1 = Math.max(a.span.x1, look.spools ? a.right[0] + 54 : -Infinity);
    const fit = Math.min(FLOOR / (FLOOR - y0), CX / (CX - x0), (W - CX) / (x1 - CX));
    if (k > 1) k = Math.max(1, Math.min(k, fit));
  }
  const scaled = k === 1 ? undefined : `translate(${CX} ${FLOOR}) scale(${k.toFixed(3)}) translate(${-CX} ${-FLOOR})`;

  const inside = (
    <>
      {drawn.inside}
      <g className="ppa-bed" style={{ transform: `translateY(${a.bed.y}px)` }}>
        {drawn.bed}
      </g>
      {ctx.shown > 0 && (
        <g clipPath={`url(#${id}-cut)`}>
          <g className="ppa-bed" style={{ transform: `translateY(${a.bed.y}px)` }}>
            <Boat cx={a.bed.cx} c={ctx.thread} />
          </g>
        </g>
      )}
      <g className="ppa-bed" style={{ transform: `translateY(${rail.y - rail.home}px)` }}>
        {drawn.gantry}
        <Extruder ctx={ctx} rail={rail} />
      </g>
      {drawn.glass}
    </>
  );

  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${W} ${H}`}
      className={`ppsc ppsc-spot ppsc-live block h-[195px] w-[252px] flex-none overflow-visible lg:h-[260px] lg:w-[336px] ${className}`}
    >
      <style>{INK_CSS + CSS}</style>
      <defs>
        {chamber && (
          <clipPath id={`${id}-door`}>
            <path d={chamber.d} />
          </clipPath>
        )}
        {/* Only what is below the nozzle has been printed. */}
        <clipPath id={`${id}-cut`}>
          <rect x={a.bed.cx - a.bed.w / 2} y={tip} width={a.bed.w} height={Math.max(8, a.bed.y - tip + 8)} />
        </clipPath>
        <radialGradient id={`${id}-light`} cx="0.5" cy="0" r="0.75">
          <stop offset="0" stopColor={MK.yellow} stopOpacity="0.7" />
          <stop offset="0.55" stopColor={MK.orange} stopOpacity="0.14" />
          <stop offset="1" stopColor={MK.orange} stopOpacity="0" />
        </radialGradient>
      </defs>

      <InkScope id={id} slip={SLIP}>
        <g transform={scaled}>
          {/* a shadow scribbled on the floor */}
          <Hatch d={dashes(a.span.x0 + 2, a.span.x1 - 2, FLOOR + 4, 2, 3.5)} />

          <g filter={WOBBLE_URL}>
            {look.ams && <Ams ctx={ctx} top={a.top} slots={slots} />}
            {drawn.back}
            {chamber ? <g clipPath={`url(#${id}-door)`}>{inside}</g> : inside}
            {drawn.front}

            {look.spools === 1 && <SideSpool ctx={ctx} a={a} />}
            {look.spools === 4 && <FourSpools ctx={ctx} a={a} />}

            {/* not set up: its network cable lies unplugged on the bench */}
            {unplugged && <Unplugged at={a.cable.at} dir={a.cable.dir} />}

            {/* offline: it dozes */}
            {/* (over the middle when a spool hangs at the side, where its tube would be) */}
            {doing === "asleep" && <Zzz x={look.spools ? CX - 12 : Math.min(CX + 90, a.span.x1 - 6)} y={Math.max(a.span.y0, 44) - 8} />}
          </g>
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
