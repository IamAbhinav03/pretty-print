import type { ModelFormat } from "@shared/geometry/types";

/*
 * Parts and plates get their picture drawn by the first browser that shows
 * them, in the part's own colour, then kept on the server. One at a time:
 * they share an offscreen canvas.
 */

type Drawable = { id: string; modelUrl: string; modelFormat: ModelFormat; colourHex: string };

const asked = new Set<string>();
let line: Promise<unknown> = Promise.resolve();

export function drawMissingPart(part: Drawable, onDone?: () => void) {
  const key = `${part.id}:${part.colourHex}`;
  if (asked.has(key)) return;
  asked.add(key);
  line = line
    .then(async () => {
      const [{ loadModel }, { drawModel }] = await Promise.all([import("@shared/geometry/load"), import("@client/three/picture")]);
      const model = await loadModel(part.modelUrl, part.modelFormat);
      const png = await drawModel(model, part.colourHex);
      const res = await fetch(`/api/parts/${part.id}/picture`, { method: "PUT", body: png });
      if (!res.ok) throw new Error(`saving the picture answered ${res.status}`);
      onDone?.();
    })
    .catch((error) => console.warn(`Could not draw part ${part.id}:`, error));
}
