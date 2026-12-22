import { box, line, shape } from "./lines";

export type Spool = { colour: string | null; /** 0 to 100, when the printer knows. */ remain: number | null };

const W = 156;
const FLANGE = 46;

/**
 * The filament box on top of a printer, from the front, standing on (x, y).
 * Each spool has its real colour and is as fat as what is left on it. A null
 * slot is empty.
 */
export function SpoolBox({ x, y, slots }: { x: number; y: number; slots: Array<Spool | null> }) {
  const base = y - 22;
  const top = base - FLANGE - 6;
  const dome = `M${x + 6} ${base}V${top + 18}Q${x + 7} ${top + 1} ${x + 26} ${top}Q${x + W / 2} ${top - 3} ${x + W - 26} ${top}Q${x + W - 7} ${top + 1} ${x + W - 6} ${top + 18}V${base}Z`;
  const behind = `M${x + 9} ${top + 9}Q${x + 20} ${top - 8} ${x + 46} ${top - 10}Q${x + W / 2 + 17} ${top - 13} ${x + W - 9} ${top - 10}Q${x + W + 10} ${top - 9} ${x + W + 11} ${top + 8}V${base - 8}L${x + W - 8} ${base}Z`;
  return (
    <g>
      {/* the lid and the base running back */}
      <path d={behind} fill="#b9b3d6" />
      <path d={shape([x + W - 2, base], [x + W + 16, base - 10], [x + W + 16, y - 11], [x + W - 2, y])} fill="#35304f" />
      <path d={dome} fill="#f4f2ff" />
      {slots.map((spool, i) => spool && <OnSide key={i} spool={spool} x={x + 15 + i * 33} floor={base + 8} />)}
      <path d={line([x + 14, top + 34], [x + 25, top + 11])} stroke="#fff" strokeWidth={5} />
      <path d={box(x, base, W, 22, 4)} fill="#4a4566" />
      <path d={line([x + 12, base + 11], [x + W - 12, base + 11])} stroke="#8d87ab" strokeWidth={2.2} strokeDasharray="22 11" />
    </g>
  );
}

/** A spool seen edge on: two rims with the wound filament between them. */
function OnSide({ spool, x, floor }: { spool: Spool; x: number; floor: number }) {
  const mid = floor - FLANGE / 2;
  // Even a bare spool has a hub; an unknown amount is drawn nearly full.
  const wound = 12 + (FLANGE - 18) * Math.sqrt((spool.remain ?? 80) / 100);
  return (
    <g strokeWidth={2.4}>
      <path d={box(x + 4, mid - wound / 2, 18, wound, 1)} fill={spool.colour ?? "#fff"} />
      <path d={[9.5, 13, 16.5].map((at) => line([x + at, mid - wound / 2 + 3], [x + at, mid + wound / 2])).join("")} strokeWidth={1.3} strokeOpacity={0.45} />
      <path d={box(x, floor - FLANGE, 5, FLANGE, 2)} fill="#fff" />
      <path d={box(x + 21, floor - FLANGE, 5, FLANGE, 2)} fill="#fff" />
    </g>
  );
}
