/*
 * The Print page's marker drawings: ink outlines, vivid marker fills, a little
 * wobble in every line. Decoration only; nothing here is read aloud.
 */

const INK = "var(--color-ink)";
const line = { stroke: INK, strokeWidth: 2.4, strokeLinecap: "round", strokeLinejoin: "round" } as const;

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
