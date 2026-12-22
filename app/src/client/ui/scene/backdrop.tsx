import { memo, useId, useMemo, type CSSProperties } from "react";

import { INK_CSS, InkScope, MK, useBoil } from "./ink";
import { FarFloor } from "./objects";
import { FLOOR, SCENE_H, SCENE_W, TONE_CLASS, sceneOf, type SceneName, type Tone } from "./scenes";

const SLIP = [2.5, 2] as const;
/** How faded each layer is: set by the tone class (INK_CSS), so it follows the theme. */
const FADE = {
  art: { opacity: "var(--sc-art)" },
  critters: { opacity: "var(--sc-critters)" },
  under: { opacity: "var(--sc-under)" },
} satisfies Record<string, CSSProperties>;

/**
 * A faint marker drawing of the makerspace along the bottom of its parent:
 * ink lines with vivid marker fills, a little life in it (spools turn,
 * nozzles glow, parts ride the conveyor) and the pixel critters who live
 * there. The parent needs `position: relative` (and usually
 * `isolation: isolate`, so this sits under the content). It never takes
 * clicks and is hidden from screen readers.
 *
 * Drawn 864 px wide on small screens, 1080 px from `lg` and 1440 px from `xl`,
 * centred, so it stays under the page's bottom padding; the floor line runs on
 * past the edges on wider screens. `scale` fixes the size
 * instead: 4 is full size (1440 × 368), 3 is three quarters.
 */
export const Backdrop = memo(function Backdrop({
  scene,
  tone = "soft",
  scale,
  still,
  className = "",
}: {
  scene: SceneName;
  /** soft: on the dotted page (drawn like night on a dark theme). night: on the chrome. */
  tone?: Tone;
  /** Size, in quarters of full size. Left out: 2.4, 3 from `lg`, 4 from `xl`. */
  scale?: number;
  /** Nothing moves and the lines hold still. */
  still?: boolean;
  className?: string;
}) {
  const id = `ppsc${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const s = useMemo(() => sceneOf(scene), [scene]);
  const boil = useBoil(`${id}-boil`, !still);
  const fixed = scale ? { width: (SCENE_W / 4) * scale, height: (SCENE_H / 4) * scale } : undefined;
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-x-0 bottom-0 -z-10 overflow-hidden select-none ${fixed ? "" : "h-[221px] lg:h-[276px] xl:h-[368px]"} ${className}`}
      style={fixed ? { height: fixed.height } : undefined}
    >
      <svg
        viewBox={`0 0 ${SCENE_W} ${SCENE_H}`}
        className={`ppsc ${TONE_CLASS[tone]} absolute bottom-0 left-1/2 max-w-none -translate-x-1/2 overflow-visible ${still ? "" : "ppsc-live"} ${fixed ? "" : "h-[221px] w-[864px] lg:h-[276px] lg:w-[1080px] xl:h-[368px] xl:w-[1440px]"}`}
        style={fixed}
      >
        <style>{INK_CSS}</style>
        <defs>
          {boil.defs}
          <radialGradient id={`${id}-warm`}>
            <stop offset="0" style={{ stopColor: MK.yellow, stopOpacity: 0.55 }} />
            <stop offset="0.55" style={{ stopColor: MK.orange, stopOpacity: 0.16 }} />
            <stop offset="1" style={{ stopColor: MK.orange, stopOpacity: 0 }} />
          </radialGradient>
          <radialGradient id={`${id}-cool`}>
            <stop offset="0" style={{ stopColor: MK.sky, stopOpacity: 0.4 }} />
            <stop offset="1" style={{ stopColor: MK.sky, stopOpacity: 0 }} />
          </radialGradient>
        </defs>
        <InkScope id={id} slip={SLIP}>
          {s.under && <g style={FADE.under}>{s.under}</g>}
          <g style={FADE.art}>
            <FarFloor w={SCENE_W} y={FLOOR} />
          </g>
          <g filter={boil.filter} style={FADE.art}>
            {s.art}
          </g>
          {s.critters && <g style={FADE.critters}>{s.critters}</g>}
        </InkScope>
      </svg>
    </div>
  );
});

export { SCENE_NAMES, type SceneName, type Tone } from "./scenes";
