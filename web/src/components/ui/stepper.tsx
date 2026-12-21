import type { ReactNode } from "react";

export type Step = { label: ReactNode; hint?: ReactNode };

/**
 * Where a wizard is. Done steps are mint with a tick, the current one is
 * sun and ringed, the rest wait in cream. Each step says its state in words
 * too, so colour is never the only signal.
 */
export function Stepper({ steps, current, className = "" }: { steps: Step[]; current: number; className?: string }) {
  return (
    <ol className={`m-0 flex list-none flex-wrap items-start gap-y-[12px] p-0 ${className}`} aria-label="Progress">
      {steps.map((step, index) => {
        const done = index < current;
        const now = index === current;
        const state = done ? "done" : now ? "now" : "next";
        return (
          <li
            key={index}
            aria-current={now ? "step" : undefined}
            className="flex min-w-[150px] flex-1 items-start gap-[10px] pr-[10px]"
          >
            <span
              aria-hidden
              className={`mt-[1px] flex h-[30px] w-[30px] flex-none items-center justify-center rounded-full border-[3px] border-ink font-mono text-[13px] font-bold ${
                done ? "bg-mint text-ink" : now ? "bg-sun text-ink ring-[4px] ring-sun-wash" : "bg-cream-3 text-ink-2"
              }`}
            >
              {done ? "✓" : index + 1}
            </span>
            <span className="min-w-0">
              <span className={`block font-display text-[16px] leading-tight ${done || now ? "text-ink" : "text-ink-3"}`}>
                {step.label}
              </span>
              <span className="mt-[3px] block font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-ink-3">
                {state}
                {step.hint ? <> · {step.hint}</> : null}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
