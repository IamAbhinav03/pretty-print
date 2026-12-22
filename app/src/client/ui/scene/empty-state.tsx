import { useId, useMemo, type CSSProperties, type ReactNode } from "react";

import { INK_CSS, InkScope, MK, useBoil } from "./ink";
import { SPOT_H, SPOT_W, spotOf, type SpotName } from "./spots";

const SLIP = [1.6, 1.3] as const;
const VARS = { "--sc-ink": MK.ink, "--sc-paper": "#ffffff", "--sc-glint": "#ffffff" } as CSSProperties;

/**
 * One of the spot drawings: marker doodles with a little life in them (the
 * loading printer draws its layers one by one). `scale` 2 is 128 × 96 px.
 * Everything stops under reduced motion.
 */
export function SpotArt({ art, scale = 2, className = "" }: { art: SpotName; scale?: number; className?: string }) {
  const id = `ppsp${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const spot = useMemo(() => spotOf(art), [art]);
  const boil = useBoil(`${id}-boil`, true);
  return (
    <svg viewBox={`0 0 ${SPOT_W} ${SPOT_H}`} width={(SPOT_W / 2) * scale} height={(SPOT_H / 2) * scale} className={`ppsc ppsc-live flex-none overflow-visible ${className}`} style={VARS} aria-hidden>
      <style>{INK_CSS + (spot.css ?? "")}</style>
      {boil.defs && <defs>{boil.defs}</defs>}
      <InkScope id={id} slip={SLIP}>
        <g filter={boil.filter}>{spot.art}</g>
        {spot.critters}
      </InkScope>
    </svg>
  );
}

/** Sizes keep the loading critter's pixels whole on retina screens. */
const SCALE = { s: 2, m: 8 / 3, l: 10 / 3 } as const;

/**
 * What a list shows when there is nothing in it, when a search finds nothing,
 * when something broke, or while it is loading: a small marker drawing, a
 * hand-lettered title, a line or two, and at most one thing to do.
 */
export function EmptyState({
  art,
  title,
  children,
  action,
  size = "m",
  className = "",
}: {
  art: SpotName;
  title: string;
  children?: ReactNode;
  /** One button or link. */
  action?: ReactNode;
  /** s: inside a card or table. m: a page section. l: the whole page. */
  size?: "s" | "m" | "l";
  className?: string;
}) {
  return (
    <div
      role={art === "loading" ? "status" : undefined}
      aria-live={art === "loading" ? "polite" : undefined}
      className={`flex flex-col items-center text-center ${size === "s" ? "gap-2 py-6" : size === "l" ? "gap-4 py-16" : "gap-3 py-10"} ${className}`}
    >
      <SpotArt art={art} scale={SCALE[size]} />
      <h2 className={`font-hand font-semibold text-text ${size === "s" ? "text-[1.2rem]" : size === "l" ? "text-[1.9rem]" : "text-[1.45rem]"} leading-tight`}>{title}</h2>
      {children && <div className={`max-w-[38ch] text-quiet ${size === "s" ? "text-[0.9rem]" : ""}`}>{children}</div>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

export { SPOT_NAMES, type SpotName } from "./spots";
