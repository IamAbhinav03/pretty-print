import type { ReactNode } from "react";

/** The small stamped label above a heading. */
export function Kicker({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={`m-0 mb-[10px] inline-block rounded-chip border-2 border-ink bg-sun px-[13px] py-[3px] font-mono text-[11.5px] font-bold uppercase tracking-[0.12em] text-ink ${className}`}
    >
      {children}
    </p>
  );
}
