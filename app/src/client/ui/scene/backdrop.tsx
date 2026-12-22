import { memo, useId } from "react";

import { SpritePaths } from "../pixel/sprite";
import { DRIFT_PERIOD, SCENE_H, SCENE_W, TONES, sceneOf, type SceneName, type Tone } from "./scenes";

/* Life in the scene: parts drift along the conveyor, nozzles glow. All of it stops under reduced motion. */
const CSS = `
@keyframes ppbd-drift { from { transform: translateX(0px); } to { transform: translateX(${DRIFT_PERIOD}px); } }
@keyframes ppbd-glow { 0%, 55% { opacity: 1; } 56%, 100% { opacity: 0.3; } }
@media (prefers-reduced-motion: no-preference) {
  .ppbd-drift { animation: ppbd-drift 14s steps(${DRIFT_PERIOD}, end) infinite; }
  .ppbd-glow { animation: ppbd-glow 1.8s steps(1, end) infinite; }
}`;

/**
 * A faint pixel makerspace along the bottom of its parent. The parent needs
 * `position: relative` (and usually `isolation: isolate`, so this sits under
 * the content). It never takes clicks and is hidden from screen readers.
 *
 * Drawn at 3× (1080 px wide) on small screens and 4× (1440 px) from `lg` up,
 * centred; give `scale` to fix it instead. Whole-number scales stay crisp.
 */
export const Backdrop = memo(function Backdrop({
  scene,
  tone = "soft",
  scale,
  still,
  className = "",
}: {
  scene: SceneName;
  /** soft: on the lavender page. night: on the dark sidebar or sign-in. */
  tone?: Tone;
  /** Screen px per pixel. Left out: 3, or 4 on large screens. */
  scale?: number;
  /** No drifting or glowing. */
  still?: boolean;
  className?: string;
}) {
  const id = useId().replace(/:/g, "");
  const s = sceneOf(scene);
  const palette = TONES[tone];
  const fixed = scale ? { width: SCENE_W * scale, height: SCENE_H * scale } : undefined;
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-x-0 bottom-0 -z-10 overflow-hidden select-none ${fixed ? "" : "h-[276px] lg:h-[368px]"} ${className}`}
      style={fixed ? { height: fixed.height } : undefined}
    >
      <svg
        viewBox={`0 0 ${SCENE_W} ${SCENE_H}`}
        className={`pixelated absolute bottom-0 left-1/2 max-w-none -translate-x-1/2 ${fixed ? "" : "h-[276px] w-[1080px] lg:h-[368px] lg:w-[1440px]"}`}
        style={fixed}
        shapeRendering="crispEdges"
      >
        {!still && <style>{CSS}</style>}
        <SpritePaths grid={s.base} palette={palette} />
        {s.drift && (
          <>
            <clipPath id={`${id}-belt`}>
              <rect x={s.drift.x} y={s.drift.y} width={s.drift.w} height={s.drift.h} />
            </clipPath>
            <g clipPath={`url(#${id}-belt)`}>
              <g className={still ? undefined : "ppbd-drift"}>
                <SpritePaths grid={s.drift.grid} palette={palette} x={s.drift.x - DRIFT_PERIOD} y={s.drift.y} />
              </g>
            </g>
          </>
        )}
        {s.glows.map((g) => (
          <g key={`${g.x},${g.y}`} className={still ? undefined : "ppbd-glow"} fill={palette.l}>
            <rect x={g.x} y={g.y} width={g.w} height={g.h} />
            <rect x={g.x - 1} y={g.y + 1} width={g.w + 2} height={1} opacity={0.45} />
          </g>
        ))}
      </svg>
    </div>
  );
});

export { SCENE_NAMES, type SceneName, type Tone } from "./scenes";
