import { useEffect } from "react";

import { savePlatePicture } from "@client/lib/data";
import type { PlateView } from "@shared/api";

const asked = new Set<number>();
let line: Promise<unknown> = Promise.resolve();

/** Draw a plate that has no picture yet and keep it. One at a time, and only once per visit. */
function drawMissing({ id, pictureUrl }: PlateView) {
  if (pictureUrl || asked.has(id)) return;
  asked.add(id);
  line = line
    .then(async () => {
      const { drawPlateOf } = await import("./draw-plate");
      await savePlatePicture(id, await drawPlateOf(id));
    })
    .catch((error) => console.warn(`Could not draw plate ${id}:`, error));
}

/** A plate with everything on it, as a drawing. Fills the box it is in. */
export function PlatePicture({ plate }: { plate: PlateView }) {
  useEffect(() => drawMissing(plate), [plate]);
  const pieces = plate.items.reduce((n, i) => n + i.copies, 0);
  const label = `Drawing of ${plate.ref} with ${pieces} ${pieces === 1 ? "piece" : "pieces"} on it`;
  return plate.pictureUrl ? (
    <img src={plate.pictureUrl} alt={label} draggable={false} className="pop-in size-full object-contain" />
  ) : (
    <SketchedPlate plate={plate} label={label} />
  );
}

/** The most drawings that still read as separate things on the little bed. */
const MOST = 12;

/** Until the real drawing is there: each print's own picture, once per copy, on an empty bed. */
function SketchedPlate({ plate, label }: { plate: PlateView; label: string }) {
  const shown = plate.items.flatMap(({ jobId, copies, pictureUrl }) => (pictureUrl ? Array.from({ length: copies }, (_, copy) => ({ key: `${jobId}-${copy}`, pictureUrl })) : [])).slice(0, MOST);
  const width = shown.length <= 2 ? "40%" : shown.length <= 4 ? "32%" : shown.length <= 6 ? "26%" : "20%";
  return (
    <div role="img" aria-label={label} className="grid size-full place-items-center [container-type:size]">
      <div className="relative aspect-[4/3] w-[min(100cqw,133cqh)]">
        <EmptyBed />
        <div className="absolute inset-x-[14%] bottom-[14%] top-[12%] flex flex-wrap content-center items-end justify-center gap-x-[2%]">
          {shown.map(({ key, pictureUrl }) => (
            <img key={key} src={pictureUrl} alt="" draggable={false} className="block aspect-[4/3] object-contain" style={{ width }} />
          ))}
        </div>
      </div>
    </div>
  );
}

const SHEET = "M66 34Q200 31 335 35Q344 36 346 44Q364 160 385 266Q386 277 375 278Q200 282 25 277Q14 276 16 265Q36 160 55 43Q57 35 66 34Z";

/** The same bed the 3D view draws: white paper, a pale grid and a hard shadow. */
function EmptyBed() {
  const grid: string[] = [];
  for (let i = 1; i < 8; i += 1) {
    const t = i / 8;
    const y = 36 + 240 * t ** 1.12;
    const lean = 40 * ((y - 36) / 240);
    grid.push(`M${62 + 276 * t} 36L${20 + 360 * t} 276`, `M${60 - lean} ${y.toFixed(1)}L${340 + lean} ${(y + (i % 2 ? 1 : -1)).toFixed(1)}`);
  }
  return (
    <svg aria-hidden viewBox="0 0 400 300" className="absolute inset-0 size-full">
      <path d={SHEET} transform="translate(4 6)" fill="var(--color-ink)" />
      <path d={SHEET} fill="#fff" />
      <path d={grid.join("")} fill="none" stroke="#c9d0ff" strokeWidth={1.6} strokeLinecap="round" />
      <path d={SHEET} fill="none" stroke="var(--color-ink)" strokeWidth={3} strokeLinejoin="round" />
    </svg>
  );
}
