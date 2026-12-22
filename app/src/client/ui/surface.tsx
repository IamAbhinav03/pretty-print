import type { ReactNode } from "react";

/** A white pixel card. `hover` lifts it toward the pointer for clickable cards. */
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

/** The top of every page: pixel title, one line, and the page's actions. */
export function PageHeader({ title, lead, actions, kicker, mono }: { title: string; lead?: ReactNode; actions?: ReactNode; kicker?: ReactNode; /** For a title that is a code (P-8KQZ3): the pixel face draws Z like 2 and 5 like S. */ mono?: boolean }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pb-6">
      <div className="min-w-0">
        {kicker && <div className="mb-1.5 text-[0.8rem] font-semibold uppercase tracking-[0.08em] text-quiet">{kicker}</div>}
        <h1 className={`${mono ? "font-mono font-bold tracking-tight" : "font-pixel"} text-[clamp(1.9rem,3.2vw,2.5rem)] leading-[1.05] text-text`}>{title}</h1>
        {lead && <p className="mt-2 max-w-[60ch] text-[0.98rem] text-quiet">{lead}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </header>
  );
}

/** One number that matters, big, with what it counts. */
export function StatTile({ value, label, hint, tone = "plain", icon }: { value: ReactNode; label: string; hint?: ReactNode; tone?: "plain" | "run" | "done" | "plan" | "flame"; icon?: ReactNode }) {
  const bar = { plain: "bg-text", run: "bg-run", done: "bg-done", plan: "bg-plan", flame: "bg-flame" }[tone];
  return (
    <div className="px px-card relative flex min-w-0 flex-col gap-1 overflow-hidden p-4 pl-5">
      <span aria-hidden className={`absolute inset-y-0 left-0 w-[4px] ${bar}`} />
      <div className="flex items-center justify-between gap-2 text-[0.84rem] font-semibold text-quiet">
        {label}
        {icon}
      </div>
      <div className="font-pixel tnum text-[2.1rem] leading-none text-text">{value}</div>
      {hint && <div className="text-[0.8rem] text-quiet">{hint}</div>}
    </div>
  );
}

/** A row of stat tiles that wraps. */
export function Stats({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">{children}</div>;
}

/** Grey placeholder blocks while something loads. */
export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`block bg-[linear-gradient(90deg,#ebe9f2_0%,#f6f5fa_50%,#ebe9f2_100%)] bg-[length:200%_100%] motion-safe:animate-[px-shimmer_1.4s_linear_infinite] ${className}`}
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
