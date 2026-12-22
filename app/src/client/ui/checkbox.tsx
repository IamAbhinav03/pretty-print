import { useEffect, useRef } from "react";

import { SpritePaths } from "./pixel/sprite";

/*
 * A pixel tick box. The tick draws itself in three steps; "some" shows a bar
 * for a row whose children are only partly picked.
 */

const TICK = [
  "........",
  "......##",
  ".....##.",
  "##..##..",
  ".####...",
  "..##....",
  "........",
  "........",
];
const BAR = ["........", "........", "........", ".######.", ".######.", "........", "........", "........"];
const INK = { "#": "currentColor" };

export type Checked = boolean | "some";

export function Checkbox({
  checked,
  onChange,
  label,
  showLabel,
  disabled,
  className = "",
}: {
  checked: Checked;
  /** Shift-click is passed along, for picking a run of rows. */
  onChange: (next: boolean, event: { shiftKey: boolean }) => void;
  /** Read aloud, and shown when `showLabel`. */
  label: string;
  showLabel?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = checked === "some";
  }, [checked]);
  const on = checked !== false;
  return (
    <label
      className={`group inline-flex select-none items-center gap-2.5 ${disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"} ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      <input
        ref={ref}
        type="checkbox"
        className="peer sr-only"
        checked={checked === true}
        disabled={disabled}
        aria-label={showLabel ? undefined : label}
        onChange={(e) => onChange(e.target.checked, { shiftKey: (e.nativeEvent as MouseEvent).shiftKey ?? false })}
      />
      <span
        aria-hidden
        className={`px grid size-[18px] flex-none place-items-center transition-colors [--px-b:2px] peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-link ${
          on ? "bg-text text-white [--px-c:var(--color-text)]" : "bg-card text-transparent [--px-c:#8a89a3] group-hover:[--px-c:var(--color-text)]"
        }`}
      >
        <svg viewBox="0 0 8 8" width={16} height={16} className={`pixelated ${on ? "motion-safe:animate-[px-tick_180ms_steps(3,end)_both]" : ""}`} shapeRendering="crispEdges" key={String(checked)}>
          <SpritePaths grid={checked === "some" ? BAR : TICK} palette={INK} />
        </svg>
      </span>
      {showLabel && <span className="text-[0.94rem] font-medium leading-snug">{label}</span>}
    </label>
  );
}

/** An on/off switch, pixel style. */
export function Switch({ on, onChange, label, dark }: { on: boolean; onChange: (on: boolean) => void; label: string; dark?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={`group inline-flex items-center gap-2.5 text-[0.88rem] font-medium ${dark ? "text-white/80 hover:text-white" : "text-text"}`}
    >
      <span
        aria-hidden
        className={`px relative h-[16px] w-[30px] flex-none transition-colors [--px-b:2px] ${on ? "bg-done [--px-c:var(--color-done)]" : dark ? "bg-night-3 [--px-c:#4b4a66]" : "bg-[#d6d4e2] [--px-c:#b9b7ca]"}`}
      >
        <span className={`absolute top-[2px] size-[12px] bg-white transition-[left] duration-150 [transition-timing-function:steps(3,end)] ${on ? "left-[16px]" : "left-[2px]"}`} />
      </span>
      {label}
    </button>
  );
}
