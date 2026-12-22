import { motion } from "motion/react";
import { useEffect, useRef } from "react";

/**
 * Otto, a bendy little octopus: the first thing most people print. It is the
 * logo, and it keeps people company while they wait. It wears whatever
 * filament colour you give it.
 */
export type Mood =
  | "happy"
  /** Arms up, mouth open: a file is hovering over it. */
  | "hungry"
  | "chewing"
  | "napping"
  /** Paddling along: something is printing or slicing. */
  | "spinning"
  | "sad"
  | "cheering";

const INK = "var(--color-ink, #17142e)";
const HEAD = "M30 88C30 46 60 18 100 18C140 18 170 46 170 88C170 122 146 140 100 140C54 140 30 122 30 88Z";
/** The same line on the other side. */
const mirror = (d: string) => d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x: string, y: string) => `${200 - Number(x)} ${y}`);
const both = (d: string) => [d, mirror(d)];

const ARMS = {
  curled: both("M50 122C40 142 14 150 12 132C11 122 22 119 26 126"),
  up: both("M48 120C22 132 -5 114 -6 88C-6 75 7 73 9 83"),
  loose: both("M50 124C42 146 26 158 12 154"),
};
const LEGS = [...both("M70 130C68 150 58 164 44 164"), ...both("M90 134C90 152 86 164 76 170")];

const armsOf = (mood: Mood) => (mood === "hungry" || mood === "cheering" ? ARMS.up : mood === "sad" || mood === "napping" ? ARMS.loose : ARMS.curled);

/** Ink eyes would vanish on black plastic, so it wears that as dark grey. */
function worn(colour: string) {
  const n = /^#[0-9a-f]{6}$/i.test(colour) ? parseInt(colour.slice(1), 16) : null;
  if (n === null) return colour;
  const light = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return light < 0.3 ? "#73717f" : colour;
}

const stroke = { fill: "none", stroke: INK, strokeWidth: 4.5, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const MOUTH: Record<"happy" | "spinning" | "napping" | "sad", string> = {
  happy: "M91 101Q100 111 109 101",
  spinning: "M91 101Q100 111 109 101",
  napping: "M95 106Q100 110 105 106",
  sad: "M91 112Q100 103 109 112",
};

export function Otto({
  mood = "happy",
  colour = "#ff7dab",
  size = 160,
  watching = false,
  className = "",
}: {
  mood?: Mood;
  /** The filament it is printed in. */
  colour?: string;
  /** Width in px. */
  size?: number;
  /** Eyes follow the pointer. For the big ones only. */
  watching?: boolean;
  className?: string;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const eyes = useRef<SVGGElement>(null);

  useEffect(() => {
    if (!watching || !window.matchMedia("(pointer: fine)").matches) return;
    const look = (event: PointerEvent) => {
      const box = svg.current?.getBoundingClientRect();
      if (!box) return;
      const dx = event.clientX - (box.left + box.width / 2);
      const dy = event.clientY - (box.top + box.height / 2);
      const reach = Math.min(1, Math.hypot(dx, dy) / 200) * 4;
      const angle = Math.atan2(dy, dx);
      eyes.current?.setAttribute("transform", `translate(${(Math.cos(angle) * reach).toFixed(2)} ${(Math.sin(angle) * reach).toFixed(2)})`);
    };
    window.addEventListener("pointermove", look, { passive: true });
    return () => window.removeEventListener("pointermove", look);
  }, [watching]);

  const skin = worn(colour);
  const paddling = mood === "spinning";
  const limbs = [...LEGS, ...armsOf(mood)];
  const limb = (d: string, i: number) => (
    <path key={i} d={d} style={paddling ? { transformOrigin: `${i % 2 ? 126 : 74}px 128px`, animation: `paddle 900ms ${(i % 3) * -300}ms ease-in-out infinite alternate` } : undefined} />
  );
  const shut = mood === "napping" ? 9 : mood === "chewing" || mood === "cheering" ? -11 : null;
  const y = mood === "sad" ? 94 : 92;

  return (
    <svg ref={svg} viewBox="-16 8 232 178" width={size} height={(size * 178) / 232} aria-hidden className={`overflow-visible ${className}`}>
      {/* All the ink first, then all the colour, so arms and head run into each other. */}
      <g fill="none" stroke={INK} strokeLinecap="round" strokeLinejoin="round">
        <g strokeWidth={25}>{limbs.map(limb)}</g>
        <path d={HEAD} strokeWidth={11} />
      </g>
      <g stroke={skin} fill="none" strokeWidth={14.5} strokeLinecap="round" strokeLinejoin="round" style={{ transition: "stroke 260ms" }}>
        {limbs.map(limb)}
      </g>
      <path d={HEAD} fill={skin} style={{ transition: "fill 260ms" }} />

      {/* layer lines, and a shine */}
      <g fill="none" strokeLinecap="round">
        <path d="M58 40Q100 27 142 40M43 55Q100 40 157 55M35 71Q100 56 165 71" stroke={INK} strokeOpacity={0.12} strokeWidth={3.4} />
        <path d="M47 63Q53 44 69 35" stroke="#fff" strokeOpacity={0.8} strokeWidth={8} />
      </g>
      <g fill="#ff2f6d" opacity={0.42}>
        <ellipse cx={50} cy={109} rx={10} ry={6.4} />
        <ellipse cx={150} cy={109} rx={10} ry={6.4} />
      </g>

      {shut !== null ? (
        <path d={[70, 130].map((x) => `M${x - 10} ${y}Q${x} ${y + shut} ${x + 10} ${y}`).join("")} {...stroke} />
      ) : (
        <g ref={eyes}>
          {[70, 130].map((x) => (
            <g key={x} style={{ transformOrigin: `${x}px ${y}px`, animation: "blink 4.6s infinite" }}>
              <ellipse cx={x} cy={y} rx={10.5} ry={12} fill={INK} />
              <circle cx={x + 3.4} cy={y - 4.8} r={3.9} fill="#fff" />
              <circle cx={x - 3.6} cy={y + 5} r={1.9} fill="#fff" />
            </g>
          ))}
        </g>
      )}
      {mood === "sad" && <path d="M58 77L76 72M142 77L124 72" {...stroke} strokeWidth={4} />}

      {mood === "hungry" || mood === "cheering" ? (
        <motion.g initial={{ scale: 0.3 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 420, damping: 15 }} style={{ transformOrigin: "100px 104px" }}>
          <path d="M85 101Q100 97 115 101Q115 123 100 123Q85 123 85 101Z" {...stroke} fill="#7a1326" />
          <path d="M91 116Q100 108 109 116Q106 121 100 121Q94 121 91 116Z" fill="#ff9dbd" />
        </motion.g>
      ) : mood === "chewing" ? (
        <ellipse cx={100} cy={106} rx={8} ry={6} {...stroke} fill="#7a1326" style={{ transformOrigin: "100px 106px", animation: "chew 420ms ease-in-out infinite" }} />
      ) : (
        <path d={MOUTH[mood]} {...stroke} />
      )}

      {mood === "napping" &&
        [0, 1, 2].map((i) => (
          <text key={i} x={164 + i * 11} y={38 - i * 13} fontSize={19 + i * 5} fontWeight={800} fill={INK} style={{ transformBox: "fill-box", animation: `snooze 3s ${i * 0.6}s ease-out infinite both` }}>
            z
          </text>
        ))}
    </svg>
  );
}
