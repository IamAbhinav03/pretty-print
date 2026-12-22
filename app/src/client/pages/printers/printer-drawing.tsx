import { useId } from "react";

import type { PrinterId } from "@shared/geometry/printers";

import { box, line, shape } from "./lines";
import { SpoolBox, type Spool } from "./spool-box";
import type { Doing } from "./words";

const FLOOR = 326;
const MID = 280;

/** Both machines at the same scale. `back` is how far the side runs back, `head` the tool head's width. */
const MACHINES = {
  H2C: { w: 262, h: 212, back: 48, body: "#ffffff", side: "#c9c4e2", trim: "#ff3d7f", head: 62, nozzles: [-15, 15], print: 1.25 },
  P2S: { w: 184, h: 184, back: 36, body: "#6f6993", side: "#4a4566", trim: "#ffd23f", head: 36, nozzles: [0], print: 1 },
} satisfies Record<PrinterId, unknown>;

const LAMP: Record<Doing, string> = {
  printing: "#ff7a1a",
  paused: "#a88bff",
  trouble: "#ff3d5c",
  idle: "#00c2a0",
  finished: "#00c2a0",
  asleep: "#b9b3d6",
  unknown: "#b9b3d6",
};

/**
 * A printer as a workshop drawing: front view, one side running back. The bed
 * sinks as the print grows, as on the real machines, and the head only moves
 * while it is printing. Fills the box it is in, standing on its lower edge.
 */
export function PrinterDrawing({ bed, doing, on, percent, thread, slots }: { bed: PrinterId; doing: Doing; /** Answering, so its light is on. */ on: boolean; percent: number; /** Colour of the filament in use. */ thread: string; slots: Array<Spool | null> }) {
  const { w, h, back, body, side, trim, head, nozzles, print } = MACHINES[bed];
  const rise = back * 0.62;
  const x0 = MID - (w + back) / 2;
  const x1 = x0 + w;
  const y1 = FLOOR - 9;
  const y0 = y1 - h;
  const cx = x0 + w / 2;
  // The door.
  const door = { x: x0 + 17, y: y0 + 37, w: w - 34, h: h - 55 };
  const floor = door.y + door.h;
  const rail = door.y + 17;
  const tip = rail + 33;
  const full = 60 * print;
  const tall = doing === "finished" ? full : doing === "printing" || doing === "paused" ? Math.max(4, (percent / 100) * full) : 0;
  const plate = tall > 0 ? tip + tall : floor - 26;

  return (
    <svg aria-hidden viewBox="40 8 480 324" preserveAspectRatio="xMidYMax" className="block size-full" fill="none" stroke="var(--color-ink)" strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round">
      {/* the bench, and the shadow on it */}
      <path d={shape([x0 + 14, FLOOR], [x1 + 4, FLOOR], [x1 + back + 34, FLOOR - rise], [x1 + back - 6, FLOOR - rise])} fill="var(--color-ink)" />
      <path d={line([x0 - 74, FLOOR], [x1 + back + 74, FLOOR])} />

      {/* feet, side and lid */}
      <path d={box(x0 + 16, y1 - 4, 26, 13, 2) + box(x1 - 42, y1 - 4, 26, 13, 2)} fill="#4a4566" />
      <path d={shape([x1 - 2, y0 + 2], [x1 + back, y0 - rise], [x1 + back, y1 - rise], [x1 - 2, y1 - 1])} fill={side} />
      <path d={[0, 1, 2, 3, 4].map((i) => line([x1 + back * 0.28, y1 - 40 - i * 13 - rise * 0.28], [x1 + back * 0.74, y1 - 40 - i * 13 - rise * 0.74])).join("")} strokeWidth={2.6} />
      <path d={shape([x0 + 2, y0], [x0 + back, y0 - rise], [x1 + back, y0 - rise], [x1, y0])} fill={side} />
      <SpoolBox x={cx - 78 + back * 0.5} y={y0 - rise * 0.42} slots={slots} />

      {/* front */}
      <path d={box(x0, y0, w, h, 6)} fill={body} />
      <path d={box(x0 + 17, y0 + 11, 52, 17, 2)} fill="var(--color-ink)" />
      {on && <path d={line([x0 + 25, y0 + 19.5], [x0 + 44, y0 + 19.5])} stroke={LAMP[doing]} strokeWidth={4.5} />}
      <path d={box(x1 - 55, y0 + 14, 38, 11, 3)} fill={LAMP[doing]} strokeWidth={2.8} />

      {/* inside */}
      <path d={box(door.x, door.y, door.w, door.h, 4)} fill={on ? "#fff3c9" : "#a9a3c6"} />
      <path d={line([door.x + 15, rail], [door.x + 15, floor - 3]) + line([door.x + door.w - 15, rail], [door.x + door.w - 15, floor - 3])} strokeWidth={2.4} />
      <g style={{ transform: `translateY(${plate}px)`, transition: "transform 600ms" }}>
        <path d={box(door.x + 8, 0, door.w - 16, 9, 2)} fill="var(--color-ink)" />
        {tall > 0 && <Growing x={cx} scale={print} tall={tall} full={full} colour={thread} />}
      </g>
      <path d={box(door.x + 5, rail - 4, door.w - 10, 9, 1)} fill="#fff" strokeWidth={2.8} />
      <g style={{ animation: doing === "printing" ? "nozzle 1.8s ease-in-out infinite" : undefined }}>
        {nozzles.map((at) => (
          <path key={at} d={shape([cx + at - 8, rail + 20], [cx + at + 8, rail + 20], [cx + at + 3, tip], [cx + at - 3, tip])} fill="#ffb347" strokeWidth={2.8} />
        ))}
        <path d={box(cx - head / 2, rail - 11, head, 33, 3)} fill={trim} />
        <path d={nozzles.flatMap((at) => [0, 1, 2].map((i) => line([cx + at - 8, rail - 1 + i * 7], [cx + at + 8, rail - 1 + i * 7]))).join("")} strokeWidth={2.6} />
      </g>
      <path d={line([door.x + 13, door.y + 62], [door.x + 37, door.y + 26]) + line([door.x + 15, door.y + 84], [door.x + 26, door.y + 67])} stroke="#fff" strokeOpacity={on ? 0.95 : 0.4} strokeWidth={5} />
      <path d={box(door.x + door.w - 9, door.y + door.h * 0.4, 7, 30, 2)} fill="#fff" strokeWidth={2.6} />
    </svg>
  );
}

/** What is being made: a bracket, drawn up to the layer the printer has reached. Stands on y = 0. */
function Growing({ x, scale, tall, full, colour }: { x: number; scale: number; tall: number; full: number; colour: string }) {
  const id = useId();
  const w = 34 * scale;
  const outline = `M${x - w} 0V${-full * 0.3}H${x - w * 0.45}L${x - w * 0.2} ${-full}H${x + w * 0.62}V${-full * 0.3}H${x + w}V0Z`;
  return (
    <g strokeWidth={3}>
      <clipPath id={`${id}a`}>
        <rect x={x - w - 4} y={-tall} width={w * 2 + 8} height={tall + 2} />
      </clipPath>
      <clipPath id={`${id}b`}>
        <path d={outline} />
      </clipPath>
      <g clipPath={`url(#${id}a)`}>
        <path d={outline} fill={colour} />
        <g clipPath={`url(#${id}b)`}>
          <path d={Array.from({ length: Math.floor(full / 7) }, (_, i) => `M${x - w} ${-7 * (i + 1)}H${x + w}`).join("")} strokeWidth={1.4} strokeOpacity={0.4} />
          <path d={`M${x - w} ${-tall}H${x + w}`} strokeWidth={5} />
        </g>
      </g>
    </g>
  );
}
