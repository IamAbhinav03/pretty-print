import { useEffect } from "react";

import { weigh } from "@client/lib/api";
import { colourOf } from "@shared/filaments";

import { UNPICKED, useLocalPicture } from "./use-picture";
import type { Draft, DraftChange } from "./use-parts";

/**
 * The work behind one file in the composer, whatever is on screen: draws its
 * picture in its colour (and measures it), and weighs it once it is up and a
 * material is picked. Shows nothing; the strip, the rows and the 3D view read
 * what it finds from the draft.
 */
export function PartWork({ draft, onChange }: { draft: Draft; onChange: (change: DraftChange) => void }) {
  const { upload, material, weight } = draft;
  const colour = colourOf(material, draft.colourName)?.hex ?? UNPICKED;
  const { picture, broken } = useLocalPicture(draft.url, draft.format, colour, (size) => onChange({ size }));

  useEffect(() => {
    if (picture !== draft.picture || broken !== draft.broken) onChange({ picture, broken });
    // Only a new drawing (or a new failure) is news.
  }, [picture, broken]);

  // Weigh it once it is up and a material is picked; again if the material changes.
  useEffect(() => {
    if (!upload || !material || weight?.material === material) return;
    const stop = new AbortController();
    weigh(upload.id, material, stop.signal).then(
      (w) => !stop.signal.aborted && onChange({ weight: { material, grams: w.grams, size: w.size } }),
      () => !stop.signal.aborted && onChange({ weight: { material, grams: null, size: null } }),
    );
    return () => stop.abort();
    // onChange is a new function every render; asking again for that would loop.
  }, [upload, material, weight?.material]);

  return null;
}
