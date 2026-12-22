import { useEffect, useState } from "react";

import { PixelIcon } from "./pixel/icons";
import { Swatch } from "./select";

/*
 * A part's picture: a drawing of the model in the colour its owner picked,
 * on a pale squared well. Until a drawing exists, a pixel cube in that
 * colour stands in, and `draw` (if given) is asked to make one.
 */

export type Thumbable = { id: string; title: string; pictureUrl: string | null; colourHex: string | null };

const asked = new Set<string>();

export function PartThumb({ part, size = 48, draw, className = "" }: { part: Thumbable; size?: number; draw?: (part: Thumbable) => void; className?: string }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    if (!part.pictureUrl && draw && !asked.has(part.id)) {
      asked.add(part.id);
      draw(part);
    }
  }, [part, draw]);
  const show = part.pictureUrl && !broken;
  return (
    <span
      className={`px squared relative grid flex-none place-items-center overflow-hidden bg-well [--px-c:var(--color-rule)] ${className}`}
      style={{ width: size, height: size }}
      title={part.title}
    >
      {show ? (
        <img src={part.pictureUrl!} alt="" draggable={false} onError={() => setBroken(true)} className="size-full object-contain p-[6%]" />
      ) : (
        <span style={{ color: part.colourHex ?? "var(--color-faint)" }} className="drop-shadow-[1px_1px_0_rgb(23_23_43/0.35)]">
          <PixelIcon name="cube" size={Math.round(size * 0.5 / 12) * 12 || 12} />
        </span>
      )}
    </span>
  );
}

/** The first part's picture; more parts show as sheets behind it and a count in the corner. */
export function ThumbStack({ parts, size = 40, draw }: { parts: Thumbable[]; size?: number; draw?: (part: Thumbable) => void }) {
  const first = parts[0];
  if (!first) return null;
  const more = parts.length - 1;
  const behind = Math.min(more, 2);
  return (
    <span className="relative inline-block flex-none" style={{ width: size + behind * 3, height: size + behind * 3 }}>
      {Array.from({ length: behind }, (_, i) => (
        <span key={i} aria-hidden className="px absolute bg-card [--px-c:var(--color-rule)]" style={{ width: size, height: size, left: (behind - i) * 3, top: (behind - i) * 3 }} />
      ))}
      <span className="absolute left-0 top-0">
        <PartThumb part={first} size={size} draw={draw} className="bg-card" />
      </span>
      {more > 0 && (
        <span className="tnum absolute -right-1.5 -top-1.5 z-[1] grid h-[18px] min-w-[18px] place-items-center bg-text px-1 text-[0.68rem] font-bold leading-none text-white" title={`${parts.length} parts`}>
          {parts.length}
        </span>
      )}
    </span>
  );
}

/** Material and colour, as people say it: ■ PLA · Black. */
export function FilamentChip({ material, colourName, colourHex, className = "" }: { material: string | null; colourName: string | null; colourHex: string | null; className?: string }) {
  return (
    <span className={`inline-flex min-w-0 items-center gap-1.5 text-[0.88rem] ${className}`}>
      <Swatch hex={colourHex} size={12} />
      <span className="truncate">
        <span className="font-semibold">{material ?? "Any"}</span>
        {colourName && <span className="text-quiet"> · {colourName}</span>}
      </span>
    </span>
  );
}
