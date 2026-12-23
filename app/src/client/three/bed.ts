import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from "three";

import type { PrinterBed } from "@shared/geometry/printers";
import { onlyZones } from "@shared/geometry/reach";

/** Paper showing round the printable area, mm. */
export const BED_MARGIN = 14;
const PX = 5;

/**
 * The strips only one nozzle reaches (an H2C's first 25 mm, left nozzle only),
 * hatched in marker with their name along them. `hot`: the plate has a part in
 * that one's strip, so it is drawn stronger.
 */
function drawZones(ctx: CanvasRenderingContext2D, bed: PrinterBed, hot: readonly number[]) {
  const m = BED_MARGIN;
  for (const zone of onlyZones(bed)) {
    const strong = hot.includes(zone.index);
    for (const [x0, y0, x1, y1] of zone.rects) {
      const [x, y, w, h] = [m + x0, m + bed.depth - y1, x1 - x0, y1 - y0];
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.fillStyle = strong ? "rgba(255, 61, 127, 0.16)" : "rgba(255, 122, 26, 0.08)";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = strong ? "rgba(179, 19, 79, 0.55)" : "rgba(160, 60, 0, 0.32)";
      ctx.lineWidth = strong ? 0.9 : 0.7;
      for (let d = -h; d < w + h; d += 3.2) {
        ctx.beginPath();
        ctx.moveTo(x + d, y + h);
        ctx.lineTo(x + d + h, y);
        ctx.stroke();
      }
      ctx.restore();
      // Its edge toward the rest of the bed, in ink, dashed like a fold.
      ctx.save();
      ctx.setLineDash([2.2, 1.6]);
      ctx.strokeStyle = strong ? "#b3134f" : "#a03c00";
      ctx.lineWidth = 0.8;
      ctx.strokeRect(x, y, w, h);
      ctx.restore();
      // The name, along the strip when it is narrow.
      if (w < 3.5 && h < 3.5) continue;
      ctx.save();
      ctx.fillStyle = strong ? "#b3134f" : "#a03c00";
      ctx.font = `700 ${Math.min(5, Math.max(2.6, Math.min(w, h) * 0.55))}px "Figtree Variable"`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.translate(x + w / 2, y + h / 2);
      if (h > w) ctx.rotate(-Math.PI / 2);
      ctx.fillText(zone.label, 0, 0);
      ctx.restore();
    }
  }
}

/** The print bed as a drawing: a sheet of paper with a ruled grid. */
function draw(canvas: HTMLCanvasElement, bed: PrinterBed, hot: readonly number[] = []) {
  const W = bed.width + BED_MARGIN * 2;
  const D = bed.depth + BED_MARGIN * 2;
  canvas.width = W * PX;
  canvas.height = D * PX;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(PX, 0, 0, PX, 0, 0);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // A sheet of paper with a hard shadow, like every other sheet on the site.
  const inset = 2;
  const drop = 3;
  const area = new Path2D();
  area.roundRect(inset, inset, W - inset * 2 - drop, D - inset * 2 - drop, 7);
  ctx.save();
  ctx.translate(drop, drop);
  ctx.fillStyle = "#17142e";
  ctx.fill(area);
  ctx.restore();
  ctx.fillStyle = "#ffffff";
  ctx.fill(area);

  // Grid every 10 mm, a stronger line every 50.
  const line = (x: number, y: number, length: number, upright: boolean, strong: boolean) => {
    ctx.strokeStyle = strong ? "#a9b5ff" : "#e4e6fb";
    ctx.lineWidth = strong ? 1.1 : 0.7;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(upright ? x : x + length, upright ? y + length : y);
    ctx.stroke();
  };
  const m = BED_MARGIN;
  for (const strong of [false, true]) {
    for (let x = 0; x <= bed.width; x += 10) if ((x % 50 === 0) === strong) line(m + x, m, bed.depth, true, strong);
    for (let y = 0; y <= bed.depth; y += 10) if ((y % 50 === 0) === strong) line(m, m + bed.depth - y, bed.width, false, strong);
  }

  drawZones(ctx, bed, hot);

  ctx.strokeStyle = "#17142e";
  ctx.lineWidth = 1.7;
  ctx.stroke(area);

  // Which edge faces you, and whose bed it is.
  ctx.fillStyle = "#17142e";
  ctx.font = '600 5.6px "Figtree Variable"';
  ctx.textAlign = "right";
  ctx.fillText(bed.name ? `Front of the ${bed.name.replace("Bambu Lab ", "")}` : "Front", W - m - 6, D - 8.2);
}

/** The bed as a mesh, printable area from (0, 0) to (width, depth), top at z = 0. */
export async function makeBed(bed: PrinterBed, hot: readonly number[] = []): Promise<Mesh> {
  await document.fonts?.load('600 20px "Figtree Variable"').catch(() => {});
  const canvas = document.createElement("canvas");
  draw(canvas, bed, hot);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  const mesh = new Mesh(
    new PlaneGeometry(bed.width + BED_MARGIN * 2, bed.depth + BED_MARGIN * 2),
    new MeshBasicMaterial({ map, transparent: true, toneMapped: false, depthWrite: false }),
  );
  // A hair lower than the models, so it never covers the line round their feet.
  mesh.position.set(bed.width / 2, bed.depth / 2, -0.6);
  mesh.renderOrder = -1;
  mesh.userData.own = true;
  return mesh;
}
