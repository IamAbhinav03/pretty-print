import { motion } from "motion/react";
import { useEffect, useRef } from "react";

import { blobPoints, markerLoop, random, smooth, wobble } from "@client/lib/sketch";

/**
 * Loopy, a spool of filament with a face. The thread is whatever colour you
 * give it, so it wears the colour a person picks.
 */
export type Mood =
  | "happy"
  /** Mouth wide open: a file is hovering over it. */
  | "hungry"
  | "chewing"
  | "napping"
  /** The thread goes round: something is printing or slicing. */
  | "spinning"
  | "sad"
  | "cheering";

/** A hand-drawn ring round (100, 100). */
function ring(radius: number, seed: number) {
  const rand = random(seed);
  const base = blobPoints(radius * 2, radius * 2, 0.01, rand).map(([x, y]): [number, number] => [x + 100 - radius, y + 100 - radius]);
  return { area: smooth(wobble(base, 0.7, rand), true), line: markerLoop(base, 1.2, rand), line2: markerLoop(base, 1.4, rand) };
}

const FLANGE = ring(80, 11);
const THREAD = ring(65, 5);
const HUB = ring(41, 23);

function Outline({ of, width = 5 }: { of: ReturnType<typeof ring>; width?: number }) {
  return (
    <g fill="none" stroke="var(--color-ink, #0a0a0a)" strokeLinecap="round">
      <path d={of.line} strokeWidth={width} />
      <path d={of.line2} strokeWidth={width * 0.5} />
    </g>
  );
}

/** Three loose turns of thread, so spinning shows. */
const TURNS = "M100 45.5A54.5 54.5 0 0 1 151 81M148 122A53 53 0 0 1 112 151.5M86 152.5A54.5 54.5 0 0 1 47 113M47 88A54 54 0 0 1 74 52M100 52A48 48 0 0 1 142 77M60 126A48 48 0 0 0 83 145";

const MOUTH: Record<Exclude<Mood, "hungry" | "chewing">, string> = {
  happy: "M87 110Q100 124 113 110",
  napping: "M94 114Q100 118 106 114",
  spinning: "M89 111Q100 121 111 111",
  sad: "M88 119Q100 106 112 119",
  cheering: "M84 107Q100 109 116 107Q113 128 100 128Q87 128 84 107Z",
};

/** Arms by mood: down, up, or reaching for the file. */
const ARMS: Partial<Record<Mood, [string, string]>> & { happy: [string, string] } = {
  happy: ["M27 128Q10 136 9 156", "M173 128Q190 136 191 156"],
  hungry: ["M27 122Q8 112 5 88", "M173 122Q192 112 195 88"],
  cheering: ["M26 112Q6 92 10 60", "M174 112Q194 92 190 60"],
  sad: ["M29 134Q18 150 22 170", "M171 134Q182 150 178 170"],
};

export function Loopy({
  mood = "happy",
  thread = "var(--color-tomato)",
  size = 160,
  watching = false,
  className = "",
}: {
  mood?: Mood;
  /** Any CSS colour. */
  thread?: string;
  size?: number;
  /** Eyes follow the pointer. For the big ones only. */
  watching?: boolean;
  className?: string;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const pupils = useRef<SVGGElement>(null);

  useEffect(() => {
    if (!watching || !window.matchMedia("(pointer: fine)").matches) return;
    const look = (event: PointerEvent) => {
      const box = svg.current?.getBoundingClientRect();
      if (!box) return;
      const dx = event.clientX - (box.left + box.width / 2);
      const dy = event.clientY - (box.top + box.height * 0.42);
      const reach = Math.min(1, Math.hypot(dx, dy) / 160);
      const angle = Math.atan2(dy, dx);
      pupils.current?.setAttribute("transform", `translate(${(Math.cos(angle) * 3.4 * reach).toFixed(2)} ${(Math.sin(angle) * 3.4 * reach).toFixed(2)})`);
    };
    window.addEventListener("pointermove", look, { passive: true });
    return () => window.removeEventListener("pointermove", look);
  }, [watching]);

  const arms = ARMS[mood] ?? ARMS.happy;
  const ink = "var(--color-ink, #0a0a0a)";
  const asleep = mood === "napping";
  const eyesShut = asleep || mood === "chewing" || mood === "cheering";

  return (
    <svg ref={svg} viewBox="-4 -16 208 236" width={size} height={(size * 236) / 208} aria-hidden className={`overflow-visible ${className}`}>
      <g fill="none" stroke={ink} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round">
        <path d="M76 174Q75 190 76 205L61 207M124 174Q125 190 124 205L139 207" />
        {arms.map((d, i) => (
          <motion.path key={i} initial={false} animate={{ d }} transition={{ type: "spring", stiffness: 320, damping: 14 }} />
        ))}
      </g>

      {/* the loose end of the thread, up top like a curl of hair */}
      {[
        { colour: ink, width: 17 },
        { colour: thread, width: 8 },
      ].map(({ colour, width }) => (
        <path key={width} d="M108 30C108 8 132 -6 144 6C154 17 140 27 132 19" fill="none" stroke={colour} strokeWidth={width} strokeLinecap="round" style={{ transition: "stroke 260ms" }} />
      ))}

      <path d={FLANGE.area} fill="#fff" />
      <Outline of={FLANGE} width={6} />
      <path d={THREAD.area} fill={thread} style={{ transition: "fill 260ms" }} />
      <g style={{ transformOrigin: "100px 100px", animation: mood === "spinning" ? "spin 1.6s linear infinite" : undefined }}>
        <path d={TURNS} fill="none" stroke="#000" strokeOpacity={0.24} strokeWidth={4} strokeLinecap="round" />
        <path d="M148 98A48 48 0 0 1 138 129" fill="none" stroke="#fff" strokeOpacity={0.55} strokeWidth={5} strokeLinecap="round" />
      </g>
      <Outline of={THREAD} width={4} />
      <path d={HUB.area} fill="#fff" />
      <Outline of={HUB} width={5} />

      {/* cheeks */}
      <g fill="var(--color-gum, #ff94c8)">
        <ellipse cx={74} cy={108} rx={6.5} ry={4.5} />
        <ellipse cx={126} cy={108} rx={6.5} ry={4.5} />
      </g>

      {/* eyes */}
      {eyesShut ? (
        <path
          d={mood === "cheering" ? "M79 98Q85 88 91 98M109 98Q115 88 121 98" : "M79 95Q85 101 91 95M109 95Q115 101 121 95"}
          fill="none"
          stroke={ink}
          strokeWidth={4.5}
          strokeLinecap="round"
        />
      ) : (
        <g ref={pupils}>
          {[85, 115].map((x) => (
            <g key={x} style={{ transformOrigin: `${x}px 94px`, animation: "blink 4.6s infinite" }}>
              <ellipse cx={x} cy={94} rx={5.4} ry={6.8} fill={ink} />
              <circle cx={x + 1.8} cy={91.4} r={1.9} fill="#fff" />
            </g>
          ))}
        </g>
      )}
      {mood === "sad" && (
        <>
          <path d="M77 84L90 80M123 84L110 80" stroke={ink} strokeWidth={4} strokeLinecap="round" />
          <path d="M122 103Q117 111 122 113Q127 111 122 103Z" fill="var(--color-sky, #5ccbff)" stroke={ink} strokeWidth={2} style={{ transformOrigin: "122px 104px", animation: "drip 2.6s ease-in infinite" }} />
        </>
      )}

      {/* mouth */}
      {mood === "hungry" ? (
        <motion.g initial={{ scale: 0.2 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 420, damping: 13 }} style={{ transformOrigin: "100px 118px" }}>
          <ellipse cx={100} cy={118} rx={14} ry={15} fill="#7a1326" stroke={ink} strokeWidth={4.5} />
          <path d="M90 126Q100 118 110 126Q106 132 100 132Q94 132 90 126Z" fill="var(--color-tomato, #ff5a47)" />
        </motion.g>
      ) : mood === "chewing" ? (
        <ellipse cx={100} cy={114} rx={9} ry={7} fill="#7a1326" stroke={ink} strokeWidth={4.5} style={{ transformOrigin: "100px 114px", animation: "chew 300ms ease-in-out infinite" }} />
      ) : (
        <path d={MOUTH[mood]} fill={mood === "cheering" ? "#7a1326" : "none"} stroke={ink} strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" />
      )}

      {asleep &&
        [0, 1, 2].map((i) => (
          <text key={i} x={150 + i * 9} y={32 - i * 12} fontSize={20 + i * 5} fontWeight={800} fill={ink} style={{ transformBox: "fill-box", animation: `snooze 2.8s ${i * 0.55}s ease-out infinite both` }}>
            z
          </text>
        ))}
    </svg>
  );
}
