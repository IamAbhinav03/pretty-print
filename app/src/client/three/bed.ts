import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from "three";

import { boxPoints, random, smooth, strokeLine, wobble } from "@client/lib/sketch";
import type { PrinterBed } from "@shared/geometry/printers";

/** Paper showing round the printable area, mm. */
export const BED_MARGIN = 14;
const PX = 5;

/** The print bed as a drawing: a sheet of paper with a wobbly grid. */
function draw(canvas: HTMLCanvasElement, bed: PrinterBed) {
  const W = bed.width + BED_MARGIN * 2;
  const D = bed.depth + BED_MARGIN * 2;
  canvas.width = W * PX;
  canvas.height = D * PX;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(PX, 0, 0, PX, 0, 0);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const rand = random(42);

  // A sheet of paper with a hard shadow, like every other box on the site.
  const inset = 2;
  const drop = 4.5;
  const sheet = boxPoints(W - inset * 2 - drop, D - inset * 2 - drop, 7, rand).map(([x, y]): [number, number] => [x + inset, y + inset]);
  const area = new Path2D(smooth(wobble(sheet, 0.5, rand), true));
  ctx.save();
  ctx.translate(drop, drop);
  ctx.fillStyle = "#17142e";
  ctx.fill(area);
  ctx.restore();
  ctx.fillStyle = "#ffffff";
  ctx.fill(area);

  // Grid every 10 mm, a stronger line every 50.
  const line = (x: number, y: number, length: number, upright: boolean, strong: boolean) => {
    ctx.save();
    ctx.translate(x, y);
    if (upright) ctx.rotate(Math.PI / 2);
    ctx.strokeStyle = strong ? "#a9b5ff" : "#e4e6fb";
    ctx.lineWidth = strong ? 1.1 : 0.7;
    ctx.stroke(new Path2D(strokeLine(length, 0.45, rand)));
    ctx.restore();
  };
  const m = BED_MARGIN;
  for (const strong of [false, true]) {
    for (let x = 0; x <= bed.width; x += 10) if ((x % 50 === 0) === strong) line(m + x, m, bed.depth, true, strong);
    for (let y = 0; y <= bed.depth; y += 10) if ((y % 50 === 0) === strong) line(m, m + bed.depth - y, bed.width, false, strong);
  }

  ctx.strokeStyle = "#17142e";
  ctx.lineWidth = 2;
  ctx.stroke(area);

  // Which edge faces you, and whose bed it is.
  ctx.fillStyle = "#17142e";
  ctx.font = '700 6px "Shantell Sans Variable"';
  ctx.textAlign = "right";
  ctx.fillText(`Front of the ${bed.name.replace("Bambu Lab ", "")}`, W - m - 6, D - 8.2);
}

/** The bed as a mesh, printable area from (0, 0) to (width, depth), top at z = 0. */
export async function makeBed(bed: PrinterBed): Promise<Mesh> {
  await document.fonts?.load('800 20px "Shantell Sans Variable"').catch(() => {});
  const canvas = document.createElement("canvas");
  draw(canvas, bed);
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
