import { Box3, Matrix4, NoToneMapping, PerspectiveCamera, Scene, WebGLRenderer } from "three";

import { PRINTER_BEDS, type PrinterId } from "@shared/geometry/printers";
import type { LoadedModel, Vec3 } from "@shared/geometry/types";

import { BED_MARGIN, makeBed } from "./bed";
import { BED_VIEW, FOV, MODEL_VIEW, frame } from "./framing";
import { disposeTree, makeInkModel } from "./ink";

/*
 * Small PNG drawings of models and plates, made off screen and kept on the
 * server, so lists show pictures instead of loading every model.
 */

let renderer: WebGLRenderer | null = null;

function studio(width: number, height: number) {
  if (!renderer) {
    renderer = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.toneMapping = NoToneMapping;
    renderer.setClearColor(0, 0);
    renderer.domElement.addEventListener("webglcontextlost", () => {
      renderer = null;
    });
  }
  renderer.setPixelRatio(2);
  renderer.setSize(width, height, false);
  return renderer;
}

type Item = { model: LoadedModel; colour: string; /** Column-major 4×4 onto the bed. Left out: as the file has it. */ matrix?: number[] };

async function shoot(items: Item[], bed: PrinterId | null, width: number, height: number, view: Vec3): Promise<Blob> {
  const scene = new Scene();
  const box = new Box3();
  const models = items.map(({ model, colour, matrix }) => {
    const ink = makeInkModel(model.geometry, colour);
    const m = matrix ? new Matrix4().fromArray(matrix) : new Matrix4();
    ink.object.applyMatrix4(m);
    scene.add(ink.object);
    box.union(new Box3().setFromArray([...model.bounds.min, ...model.bounds.max]).applyMatrix4(m));
    return ink;
  });
  if (bed) {
    const { width: w, depth: d } = PRINTER_BEDS[bed];
    scene.add(await makeBed(PRINTER_BEDS[bed]));
    box.expandByPoint(box.min.clone().set(-BED_MARGIN, -BED_MARGIN, 0));
    box.expandByPoint(box.max.clone().set(w + BED_MARGIN, d + BED_MARGIN, 0));
  }
  const camera = new PerspectiveCamera(FOV, width / height);
  frame(camera, { min: box.min.toArray(), max: box.max.toArray() }, view, bed ? 1.02 : 1.1);
  const gl = studio(width, height);
  gl.render(scene, camera);
  const blob = await new Promise<Blob | null>((resolve) => gl.domElement.toBlob(resolve, "image/png"));
  models.forEach((m) => m.dispose());
  disposeTree(scene);
  if (!blob) throw new Error("Could not draw the picture.");
  return blob;
}

/** One drawing at a time: they share a canvas. */
let line: Promise<unknown> = Promise.resolve();
function inTurn<T>(task: () => Promise<T>): Promise<T> {
  const run = line.then(task, task);
  line = run.catch(() => {});
  return run;
}

export const drawModel = (model: LoadedModel, colour: string) => inTurn(() => shoot([{ model, colour }], null, 320, 240, MODEL_VIEW));

export const drawPlate = (bed: PrinterId, items: Item[]) => inTurn(() => shoot(items, bed, 480, 360, BED_VIEW));
