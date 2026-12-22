import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from "three";

import type { PrinterBed } from "@shared/geometry/printers";

/** Paper showing round the printable area, mm. */
export const BED_MARGIN = 14;
const PX = 5;

/** The print bed: a calm grey build plate with a quiet 10 mm grid, like the app's cards. */
function draw(canvas: HTMLCanvasElement, bed: PrinterBed) {
  const W = bed.width + BED_MARGIN * 2;
  const D = bed.depth + BED_MARGIN * 2;
  canvas.width = W * PX;
  canvas.height = D * PX;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(PX, 0, 0, PX, 0, 0);

  // The plate with a soft hard-edged shadow, the same as a card on the page.
  const inset = 2;
  const drop = 2.4;
  const area = new Path2D();
  area.roundRect(inset, inset, W - inset * 2 - drop, D - inset * 2 - drop, 4);
  ctx.save();
  ctx.translate(drop, drop);
  ctx.fillStyle = "#d6d3e3";
  ctx.fill(area);
  ctx.restore();
  ctx.fillStyle = "#f1f0f6";
  ctx.fill(area);

  // The printable area a touch lighter, with a line every 10 mm and a stronger one every 50.
  const m = BED_MARGIN;
  ctx.fillStyle = "#fbfbfd";
  ctx.fillRect(m, m, bed.width, bed.depth);
  const line = (x: number, y: number, length: number, upright: boolean, strong: boolean) => {
    ctx.strokeStyle = strong ? "#cfcce0" : "#e7e5f0";
    ctx.lineWidth = strong ? 0.6 : 0.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(upright ? x : x + length, upright ? y + length : y);
    ctx.stroke();
  };
  for (const strong of [false, true]) {
    for (let x = 0; x <= bed.width; x += 10) if ((x % 50 === 0) === strong) line(m + x, m, bed.depth, true, strong);
    for (let y = 0; y <= bed.depth; y += 10) if ((y % 50 === 0) === strong) line(m, m + bed.depth - y, bed.width, false, strong);
  }
  ctx.strokeStyle = "#c3c0d4";
  ctx.lineWidth = 0.7;
  ctx.strokeRect(m, m, bed.width, bed.depth);

  ctx.strokeStyle = "#b9b6cb";
  ctx.lineWidth = 0.8;
  ctx.stroke(area);

  // Which edge faces you, and whose bed it is.
  ctx.fillStyle = "#8a89a3";
  ctx.font = '600 5.2px "Figtree Variable"';
  ctx.textAlign = "right";
  ctx.fillText(`Front of the ${bed.name.replace("Bambu Lab ", "")}`, W - m - 4, D - 7.4);
}

/** The bed as a mesh, printable area from (0, 0) to (width, depth), top at z = 0. */
export async function makeBed(bed: PrinterBed): Promise<Mesh> {
  await document.fonts?.load('600 20px "Figtree Variable"').catch(() => {});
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
