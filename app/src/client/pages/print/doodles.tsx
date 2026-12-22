/*
 * The Print page's marker drawings: ink outlines, vivid marker fills, a little
 * wobble in every line. Decoration only; nothing here is read aloud.
 */

const INK = "var(--color-ink)";
const line = { stroke: INK, strokeWidth: 2.4, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** A file and a cube dropping into a yellow box, with sparkles round it. Drop them lower with `hungry`. */
export function DropDoodle({ hungry, className = "" }: { hungry: boolean; className?: string }) {
  const fall = { transform: hungry ? "translateY(16px)" : "none", transition: "transform 260ms cubic-bezier(0.3, 1.5, 0.6, 1)" };
  return (
    <svg aria-hidden viewBox="0 0 280 160" width={280} height={160} fill="none" className={`overflow-visible ${hungry ? "pp-hungry" : ""} ${className}`}>
      {/* sparkles */}
      <path
        className="pp-twinkle"
        d="M30 26Q32.500 33 34.500 36Q41 36.500 46 38Q41 41.500 37 44Q38.500 50 39 55Q34 52 30.500 49Q25.500 52.500 21 55Q22 49.500 23.500 44.500Q19 41 15 38Q20.500 37 26 36.500Q28 31 30 26Z"
        fill="#ffd23f"
        {...line}
        strokeWidth={2.1}
      />
      <path className="pp-twinkle-late" d="M196 22Q202 14 208 22Q214 30 220 22Q226 14 232 22" stroke="#00c2a0" strokeWidth={3.4} strokeLinecap="round" />
      <path className="pp-twinkle" d="M252 46Q251.500 52 252.300 58M246 52.200Q252 51.500 258 52" stroke="#a88bff" strokeWidth={3.4} strokeLinecap="round" />
      <circle className="pp-twinkle-late" cx={20} cy={96} r={3.6} fill="#2f4bff" />
      <circle className="pp-twinkle" cx={34} cy={136} r={4.6} stroke="#ff3d7f" strokeWidth={2.6} />

      {/* the box, open: back flap, inside, left flap, side */}
      <path d="M76 84Q79 73 85 62Q131 61.500 178 63Q174.500 73.500 172 84Z" fill="#ffe57f" {...line} />
      <path d="M96 70L101 76M116 69L121 76M136 69L141 76M156 70L160 76" stroke={INK} strokeOpacity={0.3} strokeWidth={1.8} strokeLinecap="round" />
      <path d="M50 100Q99 99 148 100L172 84Q124 83 76 84Z" fill="#9d92d8" {...line} />
      <path d="M86 92L92 88M104 93L110 88M122 93L128 88M140 93L146 88" stroke={INK} strokeOpacity={0.35} strokeWidth={1.8} strokeLinecap="round" />
      <path d="M50 100L76 84Q66 79.500 57 75.500Q42 83.500 28 91.500Q39 96 50 100Z" fill="#ffd23f" {...line} />
      <path d="M148 100L172 84Q171.500 106 169.500 128L144.500 146Z" fill="#ff7a1a" {...line} />
      <path d="M154 109L163 103M152 119L164 111M151 130L164 121" stroke={INK} strokeOpacity={0.4} strokeWidth={1.8} strokeLinecap="round" />

      {/* falling: a file, a cube and their speed lines */}
      <g style={fall}>
        <g className="pp-float">
          <g transform="translate(74 6) rotate(-9)">
            <path d="M0 4Q18 2.500 33 3L46 15.500Q47 38 46 62Q24 63.200 1 62Q-1 33 0 4Z" fill="#ffffff" {...line} />
            <path d="M33 3Q32.500 10 34.500 16.200Q40.500 15.600 46 15.500Z" fill="#d9d4ee" {...line} strokeWidth={2} />
            <path d="M8 27Q21 25.800 37 27" stroke="#2f4bff" strokeWidth={4.4} strokeLinecap="round" />
            <path d="M8 37Q18 36 29 37M8 47Q22 46 36 47" stroke="#8fa0ff" strokeWidth={4.4} strokeLinecap="round" />
          </g>
          <path d="M84 -10L84 -2M96 -13L96 -6M108 -9L108 -3" stroke={INK} strokeWidth={2.2} strokeLinecap="round" />
        </g>
        <g className="pp-float-late">
          <g transform="translate(130 26) rotate(14)">
            <path d="M15 0L30 7.500L15 15L0 7.500Z" fill="#ffb3cc" {...line} />
            <path d="M0 7.500L15 15L15 32L0 24.500Z" fill="#ff3d7f" {...line} />
            <path d="M15 15L30 7.500L30 24.500L15 32Z" fill="#d81e62" {...line} />
          </g>
          <path d="M142 8L142 15M153 5L153 11" stroke={INK} strokeWidth={2.2} strokeLinecap="round" />
        </g>
      </g>

      {/* the front of the box goes over whatever drops in */}
      <path d="M50 100Q52 123 54.500 146Q99 147.500 144.500 146Q146.500 123 148 100" fill="#ffd23f" {...line} />
      <path d="M66 118Q82 116.500 98 118.500M66 128Q76 127 86 128" stroke={INK} strokeOpacity={0.55} strokeWidth={2.2} strokeLinecap="round" />
    </svg>
  );
}

/** Two arrows going round: you can turn this. */
export function TurnDoodle({ size = 18, className = "" }: { size?: number; className?: string }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" className={`inline-block flex-none ${className}`}>
      <path d="M4.200 11.500Q4.500 5.800 12 5.600Q17.200 5.700 19.400 9.500M19.800 4.600Q20.200 7.200 19.600 9.900Q17.200 10.200 14.800 9.800" />
      <path d="M19.800 12.500Q19.500 18.200 12 18.400Q6.800 18.300 4.600 14.500M4.200 19.400Q3.800 16.800 4.400 14.100Q6.800 13.800 9.200 14.200" />
    </svg>
  );
}

const STEP_FILLS = ["#ffd23f", "#8fa0ff", "#00c2a0"];

/** A number in a wobbly marker circle, for "1, 2, 3" steps. */
export function StepNumber({ n }: { n: number }) {
  return (
    <span aria-hidden className="relative inline-grid size-7 flex-none place-items-center">
      <svg viewBox="0 0 28 28" width={28} height={28} className="absolute inset-0 overflow-visible">
        <path d="M14 2.500Q24.500 2.800 25.300 13.500Q25 24.800 14.200 25.400Q3 25.200 2.700 14.300Q3.200 3.600 14 2.500Z" fill={STEP_FILLS[(n - 1) % STEP_FILLS.length]} {...line} strokeWidth={2} />
      </svg>
      <span className="font-hand relative text-[0.92rem] font-bold leading-none text-on-marker">{n}</span>
    </span>
  );
}

/** A hand-drawn plus, for the "add more" tile. */
export function PlusDoodle({ size = 22, className = "" }: { size?: number; className?: string }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" className={`inline-block flex-none ${className}`}>
      <path d="M12 4Q11.500 12 12.200 20M4 12.300Q12 11.500 20 12" />
    </svg>
  );
}
