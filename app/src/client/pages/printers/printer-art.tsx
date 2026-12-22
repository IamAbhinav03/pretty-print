import { useId, type CSSProperties } from "react";

import { SpritePaths } from "@client/ui/pixel/sprite";
import type { PrinterId } from "@shared/geometry/printers";
import type { AmsTray } from "@shared/printer-state";

import type { Doing } from "./words";

/*
 * A printer as pixel art, front on, with its filament box on top. The bed
 * sinks as the print grows, as on the real machines, and the head only runs
 * while it prints. Both machines share one canvas, so the H2C stands taller
 * than the P2S. Every shape is whole art-pixels at a whole-number scale.
 */

const INK = "#17172b";
const W = 84;
const H = 65;
const CX = 42;

type Model = {
  w: number;
  h: number;
  body: string;
  shade: string;
  trim: string;
  trimShade: string;
  head: number;
  nozzles: number[];
};

const MODELS: Record<PrinterId, Model> = {
  H2C: {
    w: 64,
    h: 50,
    body: "#ffffff",
    shade: "#e2dfee",
    trim: "#f2552c",
    trimShade: "#b93a19",
    head: 14,
    nozzles: [-3, 3],
  },
  P2S: {
    w: 50,
    h: 44,
    body: "#4a4966",
    shade: "#36354f",
    trim: "#f2a516",
    trimShade: "#a86f00",
    head: 10,
    nozzles: [0],
  },
};

const LAMP: Record<Doing, string> = {
  printing: "#f2a516",
  paused: "#7c5cff",
  trouble: "#d64545",
  idle: "#23a26d",
  finished: "#23a26d",
  connecting: "#3b5bdb",
  asleep: "#8a89a3",
  unknown: "#8a89a3",
};

/** A little boat, the print everyone tests with. Printed from the bottom row up. */
const BENCHY = [
  "...ooo..........",
  "...ofo..........",
  "..oooooooo......",
  "..offffffo......",
  "..ofwwfwwo....oo",
  "..offffffo...ofo",
  "oooooooooooooffo",
  "offfffffffffffso",
  ".offfffffffffso.",
  "..ossssssssssso.",
  "...oooooooooo...",
];
const BENCHY_W = 16;

const Z_BIG = ["oooo", "..o.", ".o..", "oooo"];
const Z_SMALL = ["ooo", ".o.", "ooo"];

const CSS = `
@keyframes ppp-head { 0%, 100% { transform: translateX(-5px); } 50% { transform: translateX(5px); } }
@keyframes ppp-lamp { 50% { opacity: 0.3; } }
@keyframes ppp-z { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-2px); } }
@media (prefers-reduced-motion: no-preference) {
  .ppp-head { animation: ppp-head 2.6s steps(10, end) infinite; }
  .ppp-lamp { animation: ppp-lamp 1.1s steps(2, end) infinite; }
  .ppp-z { animation: ppp-z 2.4s steps(2, end) infinite; }
  .ppp-z2 { animation-delay: -1.2s; }
  .ppp-bed { transition: transform 700ms steps(6, end); }
}`;

/** "#rrggbb" toward `to` by t (0–1). */
function mix(hex: string, to: string, t: number) {
  const a = parseInt(hex.slice(1), 16);
  const b = parseInt(to.slice(1), 16);
  const ch = (n: number, s: number) => (n >> s) & 255;
  const out = [16, 8, 0].map((s) => Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * t));
  return `#${out.map((n) => n.toString(16).padStart(2, "0")).join("")}`;
}

const isHex = (c: string | null | undefined): c is string => Boolean(c && /^#[0-9a-f]{6}$/i.test(c));

/** A box with its corner pixels left out, like every pixel box on the page. */
function Box({ x, y, w, h, fill, edge = INK }: { x: number; y: number; w: number; h: number; fill: string; edge?: string }) {
  return (
    <>
      <rect x={x + 1} y={y} width={w - 2} height={1} fill={edge} />
      <rect x={x + 1} y={y + h - 1} width={w - 2} height={1} fill={edge} />
      <rect x={x} y={y + 1} width={1} height={h - 2} fill={edge} />
      <rect x={x + w - 1} y={y + 1} width={1} height={h - 2} fill={edge} />
      <rect x={x + 1} y={y + 1} width={w - 2} height={h - 2} fill={fill} />
    </>
  );
}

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
  const clip = `ppp${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const m = MODELS[bed];
  const x0 = CX - m.w / 2;
  const x1 = x0 + m.w - 1;
  const y1 = H - 3;
  const y0 = y1 - m.h + 1;

  // The chamber behind the glass.
  const gx0 = x0 + 4;
  const gx1 = x1 - 4;
  const gy0 = y0 + 10;
  const gy1 = y1 - 4;
  const gw = gx1 - gx0 + 1;
  const lit = on || doing === "printing" || doing === "paused" || doing === "finished";
  const glass = lit ? "#fff6db" : "#d9d6e6";

  // How much of the boat is printed, and where the bed is.
  const busy = doing === "printing" || doing === "paused";
  const rows = doing === "finished" ? BENCHY.length : busy ? Math.max(1, Math.round((Math.max(0, Math.min(100, percent)) / 100) * BENCHY.length)) : 0;
  const tip = gy0 + 8;
  const bedY = doing === "finished" ? tip + 2 + rows : busy ? tip + 1 + rows : gy1 - 3;

  const colour = isHex(thread) ? thread : "#f2552c";
  const palette = {
    o: INK,
    f: colour,
    s: mix(colour, "#000000", 0.28),
    w: glass,
    l: mix(colour, "#ffffff", 0.45),
  };
  const shown = BENCHY.slice(BENCHY.length - rows).map((row, i) => (i === 0 && doing !== "finished" ? row.replace(/[fs]/g, "l") : row));

  // The head: over the print while it works, parked at the side otherwise.
  const headCx = busy ? CX : gx1 - Math.ceil(m.head / 2) - 2;

  // The filament box.
  const ax0 = CX - 20;
  const ay0 = y0 - 13;

  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${W} ${H}`}
      shapeRendering="crispEdges"
      className={`pixelated block h-[calc(var(--h)*3px)] w-[calc(var(--w)*3px)] flex-none lg:h-[calc(var(--h)*4px)] lg:w-[calc(var(--w)*4px)] ${className}`}
      style={{ "--w": W, "--h": H } as CSSProperties}
    >
      <style>{CSS}</style>
      <defs>
        <clipPath id={clip}>
          <rect x={gx0} y={gy0} width={gw} height={gy1 - gy0 + 1} />
        </clipPath>
      </defs>

      {/* feet */}
      <rect x={x0 + 3} y={y1 + 1} width={6} height={2} fill={INK} />
      <rect x={x1 - 8} y={y1 + 1} width={6} height={2} fill={INK} />

      {/* the filament box on top: a clear lid over four spools, and its base */}
      <Box x={ax0} y={ay0} w={40} h={13} fill="#f4f2ff" />
      {slots.map((spool, i) => {
        if (!spool) return null;
        const sx = ax0 + 3 + i * 9;
        // Seen edge on: two rims, and the wound filament between them, as fat as what is left.
        const tall = 2 + Math.round(5 * Math.sqrt((spool.remain ?? 80) / 100));
        const sy = ay0 + 1 + Math.floor((7 - tall) / 2);
        const fill = isHex(spool.colour) ? spool.colour : "#c9c6da";
        return (
          <g key={i}>
            <rect x={sx + 1} y={ay0 + 4} width={5} height={1} fill="#8d8ba6" />
            <rect x={sx + 1} y={sy} width={5} height={tall} fill={fill} />
            <rect x={sx + 1} y={sy} width={1} height={tall} fill={mix(fill, "#ffffff", 0.4)} />
            <rect x={sx + 5} y={sy} width={1} height={tall} fill={mix(fill, "#000000", 0.25)} />
            <rect x={sx} y={ay0 + 1} width={1} height={7} fill="#55546e" />
            <rect x={sx + 6} y={ay0 + 1} width={1} height={7} fill="#55546e" />
          </g>
        );
      })}
      <rect x={ax0 + 1} y={ay0 + 8} width={38} height={1} fill={INK} />
      <rect x={ax0 + 1} y={ay0 + 9} width={38} height={3} fill="#4a4966" />
      {Array.from({ length: 7 }, (_, i) => (
        <rect key={i} x={ax0 + 3 + i * 5} y={ay0 + 10} width={3} height={1} fill="#8d8ba6" />
      ))}

      {/* body */}
      <Box x={x0} y={y0} w={m.w} h={m.h} fill={m.body} />
      <rect x={x1 - 2} y={y0 + 2} width={1} height={m.h - 4} fill={m.shade} />
      <rect x={x0 + 1} y={y1 - 1} width={m.w - 2} height={1} fill={m.shade} />

      {/* screen and status light */}
      <Box x={x0 + 3} y={y0 + 2} w={12} h={5} fill="#26253d" />
      {lit && (
        <>
          <rect x={x0 + 5} y={y0 + 3} width={6} height={1} fill={doing === "trouble" ? "#ff8a8a" : "#7ce3b0"} />
          <rect x={x0 + 5} y={y0 + 5} width={3} height={1} fill={doing === "trouble" ? "#ff8a8a" : "#7ce3b0"} />
        </>
      )}
      <Box x={x1 - 12} y={y0 + 2} w={9} h={4} fill="#26253d" />
      <rect x={x1 - 11} y={y0 + 3} width={7} height={2} fill={LAMP[doing]} className={doing === "printing" || doing === "connecting" ? "ppp-lamp" : undefined} />

      {/* the door, and what is inside */}
      <Box x={x0 + 3} y={y0 + 9} w={m.w - 6} h={m.h - 12} fill={glass} />
      <g clipPath={`url(#${clip})`}>
        <rect x={gx0 + 2} y={gy0 + 3} width={1} height={gy1 - gy0} fill="#b9b6cc" />
        <rect x={gx1 - 2} y={gy0 + 3} width={1} height={gy1 - gy0} fill="#b9b6cc" />

        <g className="ppp-bed" style={{ transform: `translateY(${bedY}px)` }}>
          {rows > 0 && <SpritePaths grid={shown} palette={palette} x={CX - BENCHY_W / 2} y={-rows} />}
          <rect x={gx0 + 3} y={0} width={gw - 6} height={1} fill="#6e6d8a" />
          <rect x={gx0 + 3} y={1} width={gw - 6} height={1} fill={INK} />
        </g>

        <rect x={gx0} y={gy0 + 3} width={gw} height={1} fill="#6e6d8a" />
        <rect x={gx0} y={gy0 + 4} width={gw} height={1} fill="#4a4966" />
        <g transform={`translate(${headCx} 0)`}>
          <g className={doing === "printing" ? "ppp-head" : undefined}>
            <Box x={-Math.floor(m.head / 2)} y={gy0 + 1} w={m.head} h={6} fill={m.trim} />
            <rect x={Math.ceil(m.head / 2) - 2} y={gy0 + 2} width={1} height={4} fill={m.trimShade} />
            {m.nozzles.map((n) => (
              <g key={n}>
                <rect x={n - 1} y={gy0 + 7} width={2} height={1} fill="#c9c6da" />
                <rect x={n - 1} y={gy0 + 8} width={2} height={1} fill={doing === "printing" ? "#f2a516" : "#8d8ba6"} />
              </g>
            ))}
          </g>
        </g>

        {/* light on the glass */}
        <g fill="#ffffff" opacity={lit ? 0.9 : 0.55}>
          <rect x={gx0 + 5} y={gy0 + 6} width={1} height={1} />
          <rect x={gx0 + 4} y={gy0 + 7} width={1} height={1} />
          <rect x={gx0 + 3} y={gy0 + 8} width={1} height={1} />
          <rect x={gx0 + 4} y={gy0 + 10} width={1} height={1} />
          <rect x={gx0 + 3} y={gy0 + 11} width={1} height={1} />
        </g>
      </g>

      {/* not set up: its network cable lies unplugged on the bench */}
      {unplugged && (
        <g fill={INK}>
          <rect x={x1 + 1} y={y1 - 9} width={2} height={1} />
          <rect x={x1 + 3} y={y1 - 9} width={1} height={11} />
          <rect x={x1 + 3} y={H - 1} width={3} height={1} />
          <Box x={x1 + 5} y={H - 4} w={4} h={4} fill="#4a4966" />
          <rect x={x1 + 9} y={H - 3} width={1} height={1} fill="#c9c6da" />
          <rect x={x1 + 9} y={H - 2} width={1} height={1} fill="#c9c6da" />
        </g>
      )}

      {/* offline: it dozes */}
      {doing === "asleep" && (
        <>
          <g className="ppp-z">
            <SpritePaths grid={Z_BIG} palette={{ o: "#8a89a3" }} x={CX + 23} y={2} />
          </g>
          <g className="ppp-z ppp-z2">
            <SpritePaths grid={Z_SMALL} palette={{ o: "#b9b6cc" }} x={CX + 29} y={0} />
          </g>
        </>
      )}
    </svg>
  );
}
