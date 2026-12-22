import type { ReactNode } from "react";

import { SpritePaths } from "../pixel/sprite";
import { FULL } from "./objects";
import { LOADING_HEAD, SPOT_H, SPOT_W, spotOf, type SpotName } from "./spots";

/* The loading printer's head runs back and forth, a pixel at a time. */
const CSS = `
@keyframes ppes-head {
  0%, 100% { transform: translateX(-${LOADING_HEAD.travel}px); }
  50% { transform: translateX(${LOADING_HEAD.travel}px); }
}
@media (prefers-reduced-motion: no-preference) {
  .ppes-head { animation: ppes-head 1.6s steps(${LOADING_HEAD.travel * 2}, end) infinite; }
}`;

/** One of the spot drawings, at a whole-number scale (2 = 128×96 px). */
export function SpotArt({ art, scale = 2, className = "" }: { art: SpotName; scale?: number; className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${SPOT_W} ${SPOT_H}`}
      width={SPOT_W * scale}
      height={SPOT_H * scale}
      className={`pixelated flex-none ${className}`}
      shapeRendering="crispEdges"
      aria-hidden
    >
      <SpritePaths grid={spotOf(art)} palette={FULL} />
      {art === "loading" && (
        <>
          <style>{CSS}</style>
          <g className="ppes-head">
            <SpritePaths grid={LOADING_HEAD.grid} palette={FULL} x={LOADING_HEAD.x} y={LOADING_HEAD.y} />
          </g>
        </>
      )}
    </svg>
  );
}

/**
 * What a list shows when there is nothing in it, when a search finds nothing,
 * when something broke, or while it is loading: a small drawing, a title in
 * the pixel face, a line or two, and at most one thing to do.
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
  const scale = size === "s" ? 1.5 : size === "l" ? 3 : 2;
  return (
    <div
      role={art === "loading" ? "status" : undefined}
      aria-live={art === "loading" ? "polite" : undefined}
      className={`flex flex-col items-center text-center ${size === "s" ? "gap-2 py-6" : size === "l" ? "gap-4 py-16" : "gap-3 py-10"} ${className}`}
    >
      <SpotArt art={art} scale={scale} />
      <h2 className={`font-pixel text-text ${size === "s" ? "text-[1.1rem]" : size === "l" ? "text-[1.75rem]" : "text-[1.35rem]"} leading-tight`}>{title}</h2>
      {children && <div className={`max-w-[38ch] text-quiet ${size === "s" ? "text-[0.9rem]" : ""}`}>{children}</div>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

export { SPOT_NAMES, type SpotName } from "./spots";
