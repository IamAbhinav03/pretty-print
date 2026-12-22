import { useEffect, useState } from "react";

import { savePlatePicture } from "@client/lib/api";
import { PixelIcon } from "@client/ui/pixel/icons";
import type { PlateView } from "@shared/api";

type Drawable = Pick<PlateView, "code" | "revision" | "pictureUrl" | "objectCount">;

const asked = new Set<string>();
let line: Promise<unknown> = Promise.resolve();

/**
 * Draw a plate that has no picture yet, from its real models, and keep it on
 * the server. One at a time (they share a canvas), and once per revision per
 * visit. The server announces the new picture, so lists refetch by themselves.
 */
export function drawMissingPlate(plate: Drawable) {
  const key = `${plate.code}:${plate.revision}`;
  if (plate.pictureUrl || plate.objectCount === 0 || asked.has(key)) return;
  asked.add(key);
  line = line
    .then(async () => {
      const { drawPlateOf } = await import("./draw-plate");
      await savePlatePicture(plate.code, await drawPlateOf(plate.code));
    })
    .catch((error) => console.warn(`Could not draw ${plate.code}:`, error));
}

/** A plate with everything on it, as a drawing. Fills the box it is in. */
export function PlatePicture({ plate }: { plate: PlateView }) {
  const [broken, setBroken] = useState<string | null>(null);
  useEffect(() => drawMissingPlate(plate), [plate]);
  const label = `Drawing of ${plate.code} with ${plate.objectCount === 1 ? "1 object" : `${plate.objectCount} objects`} on it`;
  return plate.pictureUrl && broken !== plate.pictureUrl ? (
    <img src={plate.pictureUrl} alt={label} draggable={false} onError={() => setBroken(plate.pictureUrl)} className="size-full object-contain motion-safe:animate-[px-rise_220ms_ease-out]" />
  ) : (
    <SketchedPlate plate={plate} label={label} />
  );
}

/** The most pieces that still read as separate things on the little bed. */
const MOST = 12;

/** Until the real drawing is there: an empty bed with one block per copy, in its part's colour (or the part's own picture). */
/** The build plate's squares: a faint wash of link blue, in every theme. */
const PLATE_GRID = "color-mix(in srgb, var(--color-link) 9%, transparent)";

function SketchedPlate({ plate, label }: { plate: PlateView; label: string }) {
  const pieces = plate.items.flatMap((item) => Array.from({ length: item.copies }, (_, i) => ({ key: `${item.partId}-${i}`, item })));
  const shown = pieces.slice(0, MOST);
  const more = pieces.length - shown.length;
  return (
    <div role="img" aria-label={label} className="grid size-full place-items-center p-[7%]">
      <div
        className="px relative flex aspect-[4/3] max-h-full w-full flex-wrap content-center items-center justify-center gap-[4%] bg-card p-[9%] [--px-c:var(--color-text)] [--px-d:3px] [--px-dc:var(--color-text)]"
        style={{
          backgroundImage: `linear-gradient(${PLATE_GRID} 1px, transparent 1px), linear-gradient(90deg, ${PLATE_GRID} 1px, transparent 1px)`,
          backgroundSize: "10% 13.333%",
        }}
      >
        {shown.map(({ key, item }) =>
          item.pictureUrl ? (
            <img key={key} src={item.pictureUrl} alt="" draggable={false} className="aspect-[4/3] w-[22%] object-contain" />
          ) : (
            <span key={key} style={{ color: item.colourHex }} className="drop-shadow-[1px_1px_0_color-mix(in_srgb,var(--color-ink)_35%,transparent)]">
              <PixelIcon name="cube" size={24} />
            </span>
          ),
        )}
        {more > 0 && <span className="tnum font-mono text-[0.78rem] font-semibold text-quiet">+{more}</span>}
      </div>
    </div>
  );
}
