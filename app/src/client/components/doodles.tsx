import type { ReactNode } from "react";

/** Small marker drawings, all on a 24 px square, drawn in the text colour. */
const DRAWINGS = {
  down: <path d="M5 9.5Q9 13 12 16Q15.500 12.500 19 9" />,
  check: <path d="M4 13Q7.500 16 9.500 19Q13 11 20.500 5" />,
  cross: <path d="M6 5.500Q12 12.500 18.500 18.500M18 5Q12 12 5.500 19" />,
  plus: <path d="M12 4Q11.500 12 12.200 20M4 12.300Q12 11.500 20 12" />,
  back: <path d="M20 12.300Q12 11.500 4.500 12M10.500 5.500Q6.500 9 4.200 12Q7 15 10.800 18.500" />,
  file: <path d="M6 3.500Q10 3 14 3.300L19 8.500Q19.400 15 18.700 20.500Q12 21.200 5.800 20.600Q5.200 12 6 3.500ZM14 3.500Q13.700 6 14.200 8.700Q16.500 9 18.800 8.600" />,
  cube: <path d="M12 3Q16 4.800 20 7.200Q20.300 12 19.800 16.500Q16 19 12 21Q8 19.200 4 16.700Q3.800 12 4.100 7.300Q8 4.800 12 3ZM4.300 7.500Q8 9.800 12 11.600Q16 9.500 19.800 7.400M12 11.800Q11.800 16 12 20.500" />,
  bin: <path d="M4 7Q12 6 20 7M9 6.500Q9 3.500 12 3.500Q15 3.500 15 6.500M6 7.500Q6.500 14 7.300 20.500Q12 21.200 16.700 20.500Q17.700 14 18 7.500M10.200 11Q10.300 14 10.600 17M14 11Q13.800 14 13.500 17" />,
  download: <path d="M12 3.500Q11.700 9 12.100 15M6.800 10.500Q9.500 13 12 15.700Q14.800 13 17.500 10.300M4 17.500Q4 19.500 4.500 20.500Q12 21.300 19.500 20.500Q20 19 20 17.300" />,
  plane: <path d="M3.500 11Q12 7 21 3.500Q17.500 12 14.500 20.500Q12.500 16.500 10.500 13.500Q7 12.500 3.500 11ZM10.500 13.500Q15.500 8.500 20.500 4" />,
  flat: <path d="M4 19.500Q12 18.800 20 19.500M7.500 15.500Q7.200 11 7.600 7.500Q12 7 16.500 7.500Q16.800 11.500 16.500 15.500Q12 16 7.500 15.500ZM12 1.500V4.500" />,
  turn: <path d="M19 8Q16 3.500 11 4Q4.500 5 4.200 12Q4.500 19 12 20Q18.500 19.500 20 13M19.800 3.500Q19.800 6 19.200 8.500Q16.500 8.700 14.300 8.300" />,
  brush: <path d="M20.500 3.500Q14 8 9.800 13.200Q11.500 14 12.600 15.800Q17 10.500 20.500 3.500ZM9.500 14Q6.500 14 5.800 17Q5.300 19.500 3.500 20.300Q9.500 21.500 11.700 18.500Q12.500 16.500 12 15.700" />,
  hourglass: <path d="M6 3.500Q12 3 18 3.500M6 20.500Q12 21 18 20.500M7.300 4Q7 8.500 12 12Q17 15.500 16.800 20M16.800 4Q17 8.500 12 12Q7 15.500 7.300 20" />,
  slices: <path d="M4 7.500Q12 6.500 20 7.500M4.500 12.300Q12 11.500 19.500 12.200M4 17Q12 16.200 20 17" />,
  flag: <path d="M6 21Q5.500 12 5.800 3.500Q12 5.500 19 4Q17 8 18.500 12.500Q12 14 6 12.300" />,
  nozzle: <path d="M7 3.500Q12 3 17 3.500Q17.200 7 17 10Q14.500 12 13.300 15Q12 15.300 10.800 15Q9.500 12 7 10Q6.800 7 7 3.500ZM4 20.300Q8 19 12 20.200Q16 21.300 20 19.800" />,
  star: <path d="M12 3Q13.500 6.500 14.700 9Q18 9.200 21 9.700Q18.500 12.500 16.200 14.500Q17.200 17.500 17.700 20.800Q14.500 19.200 12 17.700Q9.200 19.500 6.300 20.800Q6.800 17.500 7.700 14.600Q5 12.300 3 9.800Q6 9.300 9.300 9Q10.500 6 12 3Z" />,
  uturn: <path d="M5 8.500Q11 7.500 15 8.300Q20 9.500 19.800 14Q19.500 18.500 14.500 19Q11 19.300 8 19M9.500 3.500Q7 6 4.500 8.600Q7 11 9.800 13.200" />,
  zap: <path d="M13.500 2.500Q9.500 8 5.500 13.500Q8.500 13.300 11.300 13.500Q10.500 17.500 9.800 21.500Q14.500 16 18.500 10.300Q15.500 10.500 12.800 10.300Q13.300 6.500 13.500 2.500Z" />,
  person: <path d="M12 3.500Q16 3.700 16 7.700Q15.800 11.800 12 11.700Q8.200 11.700 8 7.600Q8.200 3.700 12 3.500ZM4.500 20.500Q5 14.500 12 14.500Q19 14.500 19.500 20.500" />,
  note: <path d="M4.500 4Q12 3.300 19.500 4Q20.200 9 19.700 15Q15.500 15.500 12 15.300Q9.500 18 6.500 20.500Q7 18 6.800 15.400Q5.500 15.500 4.300 15.200Q3.800 9 4.500 4ZM8 8.200Q12 7.700 16 8.200M8 11.500Q11 11.200 13.500 11.500" />,
  pause: <path d="M8.500 4.500Q8 12 8.600 19.500M15.500 4.500Q16 12 15.400 19.500" />,
  play: <path d="M7 4Q13.500 7.500 19.500 12Q13.500 16.500 7 20Q6.500 12 7 4Z" />,
  tray: <path d="M3.500 13.500Q6 13.200 8 13.500Q8.500 16.500 12 16.500Q15.500 16.500 16 13.500Q18 13.200 20.500 13.500Q20.800 17 20.300 20Q12 20.700 3.700 20Q3.200 17 3.500 13.500ZM4 13Q5 8.500 6.500 4.500Q12 4 17.500 4.500Q19 8.500 20 13" />,
  gear: <path d="M12 8.300Q15.600 8.500 15.700 12Q15.500 15.600 12 15.700Q8.400 15.500 8.300 12Q8.500 8.500 12 8.300ZM12 3V6M12 18V21M3 12H6M18 12H21M5.600 5.600L7.800 7.800M16.200 16.200L18.400 18.400M18.400 5.600L16.200 7.800M7.800 16.200L5.600 18.400" />,
} satisfies Record<string, ReactNode>;

export type DoodleName = keyof typeof DRAWINGS;

export function Doodle({ name, size = 22, weight = 2.6, className = "" }: { name: DoodleName; size?: number; weight?: number; className?: string }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" className={`inline-block flex-none ${className}`}>
      {DRAWINGS[name]}
    </svg>
  );
}

/** A blob of paint in a colour, for colour choices and labels. */
export function Splat({ colour, size = 24, className = "" }: { colour: string | null; size?: number; className?: string }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 32 32" className={`inline-block flex-none overflow-visible ${className}`}>
      <path
        d="M13 4C16 1 21 3 21 7C22 9 25 6 28 9C31 13 27 16 26 18C26 20 29 22 27 25C24 29 20 26 18 26C16 26 16 31 12 30C8 29 10 25 8 23C6 22 2 23 2 18C2 14 6 15 7 13C8 10 9 7 13 4Z"
        fill={colour ?? "#fff"}
        stroke="var(--color-ink)"
        strokeWidth={2.6}
        strokeDasharray={colour ? undefined : "4 4"}
        style={{ transition: "fill 200ms" }}
      />
      {colour && <path d="M9.500 13Q10.500 9.500 14 8.500" fill="none" stroke="#fff" strokeOpacity={0.75} strokeWidth={2.6} strokeLinecap="round" />}
      <circle cx={29.500} cy={29} r={1.900} fill={colour ?? "#fff"} stroke="var(--color-ink)" strokeWidth={2} />
    </svg>
  );
}

/** A wobbly underline, for the page you are on. */
export function Squiggle({ className = "", colour = "currentColor" }: { className?: string; colour?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 100 10" preserveAspectRatio="none" className={`block h-[9px] w-full overflow-visible ${className}`}>
      <path d="M2 6Q14 1 26 5.500T50 5T74 5.500T98 4" fill="none" stroke={colour} strokeWidth={4} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
