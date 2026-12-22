import { useId, useState, type ComponentProps, type ReactNode } from "react";

import { Sketch } from "./sketch";

type FieldProps = {
  label: string;
  /** Keep the label for screen readers only. */
  hideLabel?: boolean;
  /** Says the field can be left empty. */
  optional?: boolean;
  error?: string | null;
  /** Something small to know, under the box. */
  hint?: ReactNode;
  className?: string;
};

/** A label, a box, and a line underneath for a hint or what is wrong. */
export function Field({ label, hideLabel, optional, error, hint, className = "", id, children }: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className={hideLabel ? "sr-only" : "font-bold"}>
        {label}
        {optional && <span className="font-medium text-pencil"> (if you like)</span>}
      </label>
      {children}
      {error ? (
        <p id={`${id}-say`} role="alert" className="text-[0.92rem] font-bold text-oops">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-say`} className="text-[0.92rem] text-pencil">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

const INSIDE = "w-full min-w-0 border-0 bg-transparent px-4 py-2.5 text-[1.06rem] outline-none placeholder:text-pencil/80";

/** The drawn box round an input. Its shadow turns blue while you type. */
function Box({ error, disabled, children }: { error?: string | null; disabled?: boolean; children: ReactNode }) {
  return (
    <Sketch
      radius={9}
      fill={disabled ? "var(--color-shade)" : undefined}
      dashed={disabled}
      line={error ? "var(--color-oops)" : disabled ? "#8b86a5" : undefined}
      shadow={disabled ? 0 : 3}
      shadowColour={error ? "var(--color-oops)" : undefined}
      className="type-here"
    >
      {children}
    </Sketch>
  );
}

const described = (id: string, { error, hint }: FieldProps) => ({
  id,
  "aria-invalid": error ? true : undefined,
  "aria-describedby": error || hint ? `${id}-say` : undefined,
});

type Own<T extends "input" | "textarea"> = FieldProps & Omit<ComponentProps<T>, keyof FieldProps | "id" | "onChange" | "value"> & { value: string; onChange: (value: string) => void };

export function TextBox({ label, optional, error, hint, className, onChange, ...rest }: Own<"input">) {
  const id = useId();
  const field = { label, optional, error, hint, className };
  return (
    <Field id={id} {...field}>
      <Box error={error} disabled={rest.disabled}>
        <input type="text" autoComplete="off" {...rest} {...described(id, field)} onChange={(e) => onChange(e.target.value)} className={INSIDE} />
      </Box>
    </Field>
  );
}

export function NoteBox({ label, optional, error, hint, className, onChange, rows = 3, ...rest }: Own<"textarea">) {
  const id = useId();
  const field = { label, optional, error, hint, className };
  return (
    <Field id={id} {...field}>
      <Box error={error} disabled={rest.disabled}>
        <textarea rows={rows} {...rest} {...described(id, field)} onChange={(e) => onChange(e.target.value)} className={`${INSIDE} block resize-y`} />
      </Box>
    </Field>
  );
}

/**
 * Just a box you type a number in. Emptying it is allowed while typing; it
 * goes back to the last good number when you leave.
 */
export function NumberBox({
  label,
  hideLabel,
  optional,
  error,
  hint,
  className,
  value,
  onChange,
  min = 0,
  max = 999,
  decimals = false,
  unit,
  disabled,
}: FieldProps & {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  decimals?: boolean;
  /** Shown inside the box, after the number. */
  unit?: string;
  disabled?: boolean;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const field = { label, hideLabel, optional, error, hint, className };
  return (
    <Field id={id} {...field}>
      <Box error={error} disabled={disabled}>
        <div className="flex items-center">
          <input
            type="number"
            inputMode={decimals ? "decimal" : "numeric"}
            min={min}
            max={max}
            step={decimals ? "any" : 1}
            disabled={disabled}
            {...described(id, field)}
            value={draft ?? String(value)}
            onChange={(e) => {
              setDraft(e.target.value);
              const n = Number(e.target.value);
              if (e.target.value === "" || !Number.isFinite(n)) return;
              const whole = decimals ? n : Math.round(n);
              if (whole >= min && whole <= max) onChange(whole);
            }}
            onBlur={() => {
              // Out of range: settle on the nearest number that is allowed.
              if (draft) {
                const n = Number(draft);
                if (Number.isFinite(n)) onChange(Math.max(min, Math.min(max, decimals ? n : Math.round(n))));
              }
              setDraft(null);
            }}
            // Scrolling the page must not change the number.
            onWheel={(e) => e.currentTarget.blur()}
            className={`plain-number ${INSIDE}`}
          />
          {unit && <span className="pr-4 text-pencil">{unit}</span>}
        </div>
      </Box>
    </Field>
  );
}

/** A box to tick. */
export function TickBox({ label, checked, onChange, disabled }: { label: ReactNode; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean }) {
  return (
    <label className={`inline-flex min-h-[44px] items-center gap-3 ${disabled ? "text-pencil" : "cursor-pointer"}`}>
      <Tick checked={checked} />
      <input type="checkbox" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="peer-focus-visible:underline peer-focus-visible:decoration-[3px] peer-focus-visible:underline-offset-4">{label}</span>
    </label>
  );
}

/** The drawn tick itself. */
export function Tick({ checked, size = 28 }: { checked: boolean; size?: number }) {
  return (
    <Sketch as="span" radius={5} fill={checked ? "var(--color-mint)" : undefined} className="inline-grid flex-none place-items-center" style={{ width: size, height: size }}>
      <svg aria-hidden viewBox="0 0 24 24" width={size + 6} height={size + 6} className="absolute -top-[7px] left-0 overflow-visible">
        <path
          d="M4 13Q7.500 16 9.500 19Q13 11 21 4"
          fill="none"
          stroke="var(--color-ink)"
          strokeWidth={4}
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={1}
          strokeDasharray={1}
          strokeDashoffset={checked ? 0 : 1}
          opacity={checked ? 1 : 0}
          style={{ transition: "stroke-dashoffset 180ms ease-out" }}
        />
      </svg>
    </Sketch>
  );
}
