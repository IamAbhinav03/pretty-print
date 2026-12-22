import { useEffect, useRef } from "react";

/*
 * A marker tick box. Ticking fills it with yellow marker and the tick is
 * drawn on with a pen stroke, a little too big for its box; "some" shows a
 * short squiggle for a row whose children are only partly picked.
 */

const TICK = "M3.6 12.4Q6.6 14.6 8.8 18.2Q12.6 9.6 20.6 3.4";
const SOME = "M5.5 12.6Q8 10.6 10.4 12.4Q13 14 15.4 12Q17 10.8 18.6 11.8";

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
        className={`px relative grid size-[18px] flex-none place-items-center [--px-b:2px] [--px-r:4px] peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-link ${
          on ? "bg-flame [--px-c:var(--color-ink)] [--px-d:2px] [--px-dc:var(--color-ink)]" : `bg-card ${disabled ? "[--px-c:var(--ui-off-edge)]" : "[--px-c:var(--color-ink)] group-hover:bg-flame-wash"}`
        }`}
      >
        {on && (
          <svg viewBox="0 0 24 24" width={22} height={22} className="absolute -right-[3px] -top-[5px] overflow-visible text-on-marker" fill="none" stroke="currentColor" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" key={String(checked)}>
            <path d={checked === "some" ? SOME : TICK} pathLength={1} className="draw-in [--draw-time:260ms]" />
          </svg>
        )}
      </span>
      {showLabel && <span className="text-[0.94rem] font-medium leading-snug">{label}</span>}
    </label>
  );
}

/** An on/off switch, drawn in marker. */
export function Switch({ on, onChange, label, dark }: { on: boolean; onChange: (on: boolean) => void; label: string; dark?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={`group inline-flex items-center gap-2.5 text-[0.88rem] font-medium ${dark ? "text-on-night/80 hover:text-on-night" : "text-text"}`}
    >
      <span
        aria-hidden
        className={`px relative h-[18px] w-[34px] flex-none rounded-[10px_9px_10px_8px/9px_10px_8px_10px] [--px-b:2px] ${
          on ? `bg-done ${dark ? "[--px-c:var(--color-on-night)]" : "[--px-c:var(--color-ink)]"}` : dark ? "bg-night-3 [--px-c:var(--color-on-night-quiet)]" : "bg-rule-2 [--px-c:var(--color-ink)]"
        }`}
      >
        <span
          className={`absolute top-[2px] size-[14px] rounded-[50%_45%_52%_48%/48%_52%_45%_50%] bg-card shadow-[0_0_0_2px_var(--color-ink)] transition-[left] duration-200 [transition-timing-function:cubic-bezier(0.3,0.7,0.4,1.5)] ${on ? "left-[18px]" : "left-[2px]"}`}
        />
      </span>
      {label}
    </button>
  );
}
