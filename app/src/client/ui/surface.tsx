import type { ReactNode } from "react";

/** A sheet of paper with an ink edge. `hover` lifts it toward the pointer for clickable cards. */
export function Card({ children, hover, className = "", as: As = "div", ...rest }: { children: ReactNode; hover?: boolean; className?: string; as?: "div" | "section" | "article" | "li" } & Record<string, unknown>) {
  return (
    <As className={`px px-card ${hover ? "px-card-hover cursor-pointer" : ""} ${className}`} {...rest}>
      {children}
    </As>
  );
}

/** A titled block inside a page. */
export function Section({ title, aside, children, className = "", id }: { title: ReactNode; aside?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section className={className} id={id}>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-[1.05rem] font-bold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/**
 * A marker stroke under some words, drawn in when it first shows. Stretches
 * to the width of what it sits under.
 */
export function MarkerLine({ colour = "var(--color-flame)", width = 7, delay = 120, className = "" }: { colour?: string; width?: number; delay?: number; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 200 16" preserveAspectRatio="none" className={`pointer-events-none absolute overflow-visible ${className}`}>
      <path
        d="M3 10.5C38 5 70 12.5 104 8.2S170 5.6 197 9.4"
        pathLength={1}
        fill="none"
        stroke={colour}
        strokeWidth={width}
        strokeLinecap="round"
        className="draw-in"
        style={{ ["--draw-time" as string]: "700ms", ["--draw-delay" as string]: `${delay}ms` }}
      />
    </svg>
  );
}

/** The top of every page: hand-lettered title with a marker line drawn under it, one line, and the page's actions. */
export function PageHeader({ title, lead, actions, kicker, mono }: { title: string; lead?: ReactNode; actions?: ReactNode; kicker?: ReactNode; /** For a title that is a code (P-8KQZ3): codes are never set in a decorative face. */ mono?: boolean }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pb-6">
      <div className="min-w-0">
        {kicker && <div className="mb-1.5 text-[0.8rem] font-semibold uppercase tracking-[0.08em] text-quiet">{kicker}</div>}
        <h1 className={`${mono ? "font-mono font-bold tracking-tight" : "font-hand"} text-[clamp(1.9rem,3.2vw,2.6rem)] leading-[1.08] text-text`}>
          <span className="relative isolate inline-block" key={title}>
            {/* On a dark page light letters would drown in the marker, so it drops below them. */}
            <MarkerLine className="-bottom-[0.12em] left-[-3%] -z-10 h-[0.42em] w-[106%] dark:-bottom-[0.2em] dark:h-[0.26em]" width={11} />
            {title}
          </span>
        </h1>
        {lead && <p className="mt-2.5 max-w-[60ch] text-[0.98rem] text-quiet">{lead}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </header>
  );
}

const TONE_MARK = { plain: "var(--color-marker-sky)", run: "var(--color-run)", done: "var(--color-done)", plan: "var(--color-plan)", flame: "var(--color-flame)" } as const;

/** One number that matters, big and hand-lettered over a swipe of marker, with what it counts. */
export function StatTile({ value, label, hint, tone = "plain", icon }: { value: ReactNode; label: string; hint?: ReactNode; tone?: "plain" | "run" | "done" | "plan" | "flame"; icon?: ReactNode }) {
  return (
    <div className="px px-card relative flex min-w-0 flex-col gap-1 p-4">
      <div className="flex items-center justify-between gap-2 text-[0.84rem] font-semibold text-quiet">
        {label}
        {icon && <span className="text-text">{icon}</span>}
      </div>
      <div className="font-hand tnum relative isolate self-start text-[2.2rem] leading-none text-text">
        {/* Fainter on a dark page, so the light number stays readable over it. */}
        <MarkerLine colour={TONE_MARK[tone]} className="bottom-[0.02em] left-[-10%] -z-10 h-[0.5em] w-[125%] opacity-80 dark:opacity-40" width={14} delay={250} />
        {value}
      </div>
      {hint && <div className="text-[0.8rem] text-quiet">{hint}</div>}
    </div>
  );
}

/** A row of stat tiles that wraps. `className` sets other columns (the default is 2, then 4 on wide screens). */
export function Stats({ children, className = "lg:grid-cols-4" }: { children: ReactNode; className?: string }) {
  return <div className={`grid grid-cols-2 gap-4 ${className}`}>{children}</div>;
}

/** Pale pencil blocks while something loads. */
export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`block rounded-[7px_3px_6px_4px/4px_6px_3px_7px] bg-[linear-gradient(90deg,var(--color-rule-2)_0%,var(--color-well)_50%,var(--color-rule-2)_100%)] bg-[length:200%_100%] motion-safe:animate-[px-shimmer_1.4s_linear_infinite] ${className}`}
    />
  );
}

/** Label over value, for facts in a drawer: "Material — PLA". */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[0.78rem] font-semibold uppercase tracking-[0.06em] text-faint">{label}</dt>
      <dd className="m-0 mt-0.5 text-[0.94rem] font-medium text-text">{children}</dd>
    </div>
  );
}
