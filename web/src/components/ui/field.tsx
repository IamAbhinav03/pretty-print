import type { ComponentProps, ReactNode } from "react";

const CONTROL =
  "w-full rounded-card border-[3px] border-ink bg-porcelain px-[15px] py-[11px] text-[16px] text-ink placeholder:text-ink-3 disabled:bg-cream-2 disabled:text-ink-2 aria-[invalid=true]:border-cherry-dk aria-[invalid=true]:bg-cherry-wash";

export function Label({
  htmlFor,
  children,
  optional = false,
  className = "",
}: {
  htmlFor?: string;
  children: ReactNode;
  optional?: boolean;
  className?: string;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className={`mb-[6px] block font-mono text-[12px] font-bold uppercase tracking-[0.1em] text-ink-2 ${className}`}
    >
      {children}
      {optional && <span className="ml-[6px] font-normal normal-case tracking-normal text-ink-3">(optional)</span>}
    </label>
  );
}

export function Input({ className = "", ...props }: ComponentProps<"input">) {
  return <input className={`${CONTROL} ${className}`} {...props} />;
}

export function Textarea({ className = "", rows = 3, ...props }: ComponentProps<"textarea">) {
  return <textarea rows={rows} className={`${CONTROL} resize-y leading-[1.5] ${className}`} {...props} />;
}

export function Select({ className = "", children, ...props }: ComponentProps<"select">) {
  return (
    <div className="relative">
      <select className={`${CONTROL} appearance-none pr-[44px] ${className}`} {...props}>
        {children}
      </select>
      <span
        aria-hidden
        className="pointer-events-none absolute right-[16px] top-1/2 -translate-y-1/2 font-mono text-[14px] font-bold text-ink"
      >
        ▾
      </span>
    </div>
  );
}

export function Hint({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} className="m-0 mt-[6px] text-[13.5px] leading-[1.4] text-ink-3">
      {children}
    </p>
  );
}

export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="m-0 mt-[6px] text-[13.5px] font-bold leading-[1.4] text-cherry-dk">
      {children}
    </p>
  );
}

/**
 * A labelled control with its hint and error. Pass the control as children
 * and give it the same `id` as `htmlFor`; wire `aria-describedby` to
 * `${htmlFor}-hint` / `${htmlFor}-error` if you want them read out.
 */
export function Field({
  label,
  htmlFor,
  hint,
  error,
  optional,
  className = "",
  children,
}: {
  label: ReactNode;
  htmlFor: string;
  hint?: ReactNode;
  error?: ReactNode;
  optional?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <Label htmlFor={htmlFor} optional={optional}>
        {label}
      </Label>
      {children}
      {error ? (
        <FieldError id={`${htmlFor}-error`}>{error}</FieldError>
      ) : (
        hint && <Hint id={`${htmlFor}-hint`}>{hint}</Hint>
      )}
    </div>
  );
}
