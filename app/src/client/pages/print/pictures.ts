import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef } from "react";

import { drawMissingPart } from "@client/lib/pictures";
import type { PartView } from "@shared/api";

/**
 * PartThumb's `draw` for parts with no picture yet: draws each in its colour
 * and saves it, then refetches the jobs once a batch of drawings is in.
 */
export function useDrawPart(parts: PartView[]) {
  const client = useQueryClient();
  const byId = new Map(parts.map((p) => [p.id, p]));
  const lookup = useRef(byId);
  lookup.current = byId;
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  return useCallback(
    (thumb: { id: string }) => {
      const part = lookup.current.get(thumb.id);
      if (!part) return;
      drawMissingPart(part, () => {
        clearTimeout(timer.current);
        timer.current = setTimeout(() => void client.invalidateQueries({ queryKey: ["jobs"] }), 800);
      });
    },
    [client],
  );
}
