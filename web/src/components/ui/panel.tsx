import type { ReactNode } from "react";

export type PanelTone = "sun" | "aqua" | "mint" | "chrome" | "cherry" | "cream" | "ink";

const BAR: Record<PanelTone, string> = {
  sun: "bg-sun text-ink",
  aqua: "bg-aqua text-ink",
  mint: "bg-mint text-ink",
  chrome: "bg-chrome text-ink",
  cherry: "bg-cherry-dk text-cream",
  cream: "bg-cream-2 text-ink",
  ink: "bg-ink text-cream",
};

/**
 * The house panel: a striped colour bar with its title, a body, and
 * optionally a checkerboard foot. Bar, body, trim — the recipe every big
 * surface in the app is built from.
 */
export function Panel({
  title,
  tone = "cream",
  actions,
  foot = false,
  padded = true,
  shadow = "lg",
  className = "",
  bodyClassName = "",
  children,
}: {
  title?: ReactNode;
  tone?: PanelTone;
  /** Shown at the right of the title bar. */
  actions?: ReactNode;
  /** Checkerboard trim along the bottom edge. */
  foot?: boolean;
  padded?: boolean;
  shadow?: "lg" | "md" | "none";
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}) {
  const drop = { lg: "shadow-stamp-lg", md: "shadow-stamp", none: "" }[shadow];
  return (
    <section
      className={`overflow-hidden rounded-panel border-[3px] border-ink bg-porcelain ${drop} ${className}`}
    >
      {title && (
        <header
          className={`layers flex flex-wrap items-center justify-between gap-[10px] border-b-[3px] border-ink px-[20px] py-[10px] ${BAR[tone]}`}
        >
          <h2 className="m-0 font-display text-[19px] leading-tight">{title}</h2>
          {actions && <div className="flex flex-wrap items-center gap-[8px]">{actions}</div>}
        </header>
      )}
      <div className={`${padded ? "p-[20px]" : ""} ${bodyClassName}`}>{children}</div>
      {foot && <div aria-hidden className="checker h-[10px] border-t-[3px] border-ink" />}
    </section>
  );
}
