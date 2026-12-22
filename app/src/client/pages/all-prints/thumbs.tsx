import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";

import type { PartView } from "@shared/api";
import { drawMissingPart } from "@client/lib/pictures";
import { PartThumb, ThumbStack, type Thumbable } from "@client/ui/part-thumb";

/*
 * Part pictures in the owner's colour. A part with no picture yet gets one
 * drawn here (one at a time, in the background) and saved for everyone.
 * The list refetches once the drawing settles, not after every picture.
 */

export const thumbOf = (p: PartView): Thumbable => ({ id: p.id, title: p.modelName, pictureUrl: p.pictureUrl, colourHex: p.colourHex });

export function useDrawPart() {
  const client = useQueryClient();
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return useCallback(
    (part: PartView) => {
      if (part.pictureUrl) return;
      drawMissingPart(part, () => {
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => void client.invalidateQueries({ queryKey: ["jobs"] }), 1500);
      });
    },
    [client],
  );
}

export type DrawPart = ReturnType<typeof useDrawPart>;

/** Ask for a drawing when a part has none, again if its colour changes. */
function useDrawn(parts: PartView[], draw: DrawPart) {
  const key = parts.map((p) => `${p.id}:${p.colourHex}:${p.pictureUrl ? 1 : 0}`).join(",");
  useEffect(() => {
    for (const p of parts) if (!p.pictureUrl) draw(p);
    // The key says when anything that matters changed.
  }, [key, draw]);
}

export function PartPicture({ part, size, draw }: { part: PartView; size: number; draw: DrawPart }) {
  useDrawn([part], draw);
  return <PartThumb part={thumbOf(part)} size={size} />;
}

/** A job's parts as a stack: the first part's picture in front. */
export function JobPicture({ parts, size, draw }: { parts: PartView[]; size: number; draw: DrawPart }) {
  useDrawn(parts.slice(0, 1), draw);
  return <ThumbStack parts={parts.map(thumbOf)} size={size} />;
}
