import { BufferAttribute, BufferGeometry, Matrix4 } from "three";
import { strFromU8, unzipSync } from "fflate";
import { finishGeometry } from "./finish";
import type { LoadedModel, ModelPart } from "./types";

/*
 * A small 3MF reader, written for the slicer's needs rather than three's
 * 3MFLoader, which indexes the mesh, can regroup triangles by material, and
 * does not follow the production extension's `p:path` components that Bambu
 * Studio writes (3D/3dmodel.model → 3D/Objects/object_N.model).
 *
 * What it reads: the root model (from _rels/.rels, else 3D/3dmodel.model), its
 * <build> items, objects with a <mesh>, and objects made of <component>s, which
 * may point into other model files. Colours, materials, beam lattices and
 * slices are ignored.
 *
 * Triangle order (what support painting indexes into): build items in file
 * order; within an item, components depth-first in file order; within a mesh
 * object, its <triangle>s in file order. Each mesh instance becomes one
 * ModelPart with its triangle range, so triangle t of the merged geometry is
 * triangle (t - part.triangleStart) of object part.objectId in part.path.
 *
 * Coordinates: build and component transforms are applied, then the root
 * model's `unit` scales everything to millimetres. A file whose sub-models use
 * a different unit than the root is read in the root's unit (rare; noted).
 */

const UNIT_TO_MM: Record<string, number> = {
  micron: 0.001,
  millimeter: 1,
  centimeter: 10,
  inch: 25.4,
  foot: 304.8,
  meter: 1000,
};

const NS = "(?:[\\w.-]+:)?";
const OBJECT_RE = new RegExp(`<(${NS})object\\b([^>]*?)(?:\\/>|>([\\s\\S]*?)<\\/\\1object\\s*>)`, "g");
const VERTEX_RE = new RegExp(`<${NS}vertex\\b([^>]*)>`, "g");
const TRIANGLE_RE = new RegExp(`<${NS}triangle\\b([^>]*)>`, "g");
const COMPONENT_RE = new RegExp(`<${NS}component\\b([^>]*)>`, "g");
const BUILD_RE = new RegExp(`<(${NS})build\\b[^>]*>([\\s\\S]*?)<\\/\\1build\\s*>`);
const ITEM_RE = new RegExp(`<${NS}item\\b([^>]*)>`, "g");
const MODEL_TAG_RE = new RegExp(`<${NS}model\\b([^>]*)>`);
const MESH_RE = new RegExp(`<${NS}mesh\\b`);

/** One attribute's value from a tag's attribute text. Matches `name=` with or without a namespace prefix. */
function attr(text: string, name: string): string | undefined {
  const re = new RegExp(`(?:^|\\s)(?:[\\w.-]+:)?${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`);
  const m = re.exec(text);
  if (!m) return undefined;
  return m[1] ?? m[2];
}

/** Faster fixed-name lookups for the hot loops. */
function numberAttr(text: string, re: RegExp): number {
  const m = re.exec(text);
  return m ? Number(m[1] ?? m[2]) : NaN;
}
const X_RE = /(?:^|\s)x\s*=\s*(?:"([^"]*)"|'([^']*)')/;
const Y_RE = /(?:^|\s)y\s*=\s*(?:"([^"]*)"|'([^']*)')/;
const Z_RE = /(?:^|\s)z\s*=\s*(?:"([^"]*)"|'([^']*)')/;
const V1_RE = /(?:^|\s)v1\s*=\s*(?:"([^"]*)"|'([^']*)')/;
const V2_RE = /(?:^|\s)v2\s*=\s*(?:"([^"]*)"|'([^']*)')/;
const V3_RE = /(?:^|\s)v3\s*=\s*(?:"([^"]*)"|'([^']*)')/;

function decodeEntities(value: string) {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&amp;/g, "&");
}

/** A 3MF transform "m00 m01 m02 m10 m11 m12 m20 m21 m22 m30 m31 m32" (row-vector form) as a three Matrix4. */
export function parse3mfTransform(value: string | undefined): Matrix4 {
  const matrix = new Matrix4();
  if (!value) return matrix;
  const m = value.trim().split(/\s+/).map(Number);
  if (m.length !== 12 || m.some((n) => !Number.isFinite(n))) return matrix;
  // A point is a row vector: p' = [x y z 1] · M, so M's columns become three's rows.
  matrix.set(m[0], m[3], m[6], m[9], m[1], m[4], m[7], m[10], m[2], m[5], m[8], m[11], 0, 0, 0, 1);
  return matrix;
}

type MeshObject = { kind: "mesh"; id: string; name?: string; vertices: Float64Array; triangles: Uint32Array };
type ComponentRef = { objectId: string; path?: string; transform: Matrix4 };
type ComponentObject = { kind: "components"; id: string; name?: string; components: ComponentRef[] };
type ModelObject = MeshObject | ComponentObject;
type ModelFile = { unit: number; objects: Map<string, ModelObject>; build: ComponentRef[] };

function normalisePath(path: string) {
  return path.replace(/^\/+/, "");
}

function parseMesh(id: string, name: string | undefined, body: string): MeshObject {
  const coords: number[] = [];
  VERTEX_RE.lastIndex = 0;
  for (let m = VERTEX_RE.exec(body); m; m = VERTEX_RE.exec(body)) {
    coords.push(numberAttr(m[1], X_RE), numberAttr(m[1], Y_RE), numberAttr(m[1], Z_RE));
  }
  const indices: number[] = [];
  TRIANGLE_RE.lastIndex = 0;
  for (let m = TRIANGLE_RE.exec(body); m; m = TRIANGLE_RE.exec(body)) {
    indices.push(numberAttr(m[1], V1_RE), numberAttr(m[1], V2_RE), numberAttr(m[1], V3_RE));
  }
  const vertices = Float64Array.from(coords);
  const vertexCount = vertices.length / 3;
  const triangles = new Uint32Array(indices.length);
  for (let i = 0; i < indices.length; i += 1) {
    const v = indices[i];
    if (!Number.isInteger(v) || v < 0 || v >= vertexCount) {
      throw new Error(`Object ${id} in the 3MF points at a vertex that isn't there.`);
    }
    triangles[i] = v;
  }
  return { kind: "mesh", id, name, vertices, triangles };
}

function parseModelFile(xml: string): ModelFile {
  const modelTag = MODEL_TAG_RE.exec(xml);
  const unitName = modelTag ? attr(modelTag[1], "unit") : undefined;
  const unit = UNIT_TO_MM[unitName ?? "millimeter"] ?? 1;

  const objects = new Map<string, ModelObject>();
  OBJECT_RE.lastIndex = 0;
  for (let m = OBJECT_RE.exec(xml); m; m = OBJECT_RE.exec(xml)) {
    const attrs = m[2];
    const body = m[3] ?? "";
    const id = attr(attrs, "id");
    if (!id) continue;
    const rawName = attr(attrs, "name");
    const name = rawName ? decodeEntities(rawName) : undefined;
    if (MESH_RE.test(body)) {
      objects.set(id, parseMesh(id, name, body));
      continue;
    }
    const components: ComponentRef[] = [];
    COMPONENT_RE.lastIndex = 0;
    for (let c = COMPONENT_RE.exec(body); c; c = COMPONENT_RE.exec(body)) {
      const objectId = attr(c[1], "objectid");
      if (!objectId) continue;
      const path = attr(c[1], "path");
      components.push({ objectId, path: path ? normalisePath(path) : undefined, transform: parse3mfTransform(attr(c[1], "transform")) });
    }
    objects.set(id, { kind: "components", id, name, components });
  }

  const build: ComponentRef[] = [];
  const buildMatch = BUILD_RE.exec(xml);
  if (buildMatch) {
    ITEM_RE.lastIndex = 0;
    for (let m = ITEM_RE.exec(buildMatch[2]); m; m = ITEM_RE.exec(buildMatch[2])) {
      const objectId = attr(m[1], "objectid");
      if (!objectId) continue;
      const path = attr(m[1], "path");
      build.push({ objectId, path: path ? normalisePath(path) : undefined, transform: parse3mfTransform(attr(m[1], "transform")) });
    }
  }
  return { unit, objects, build };
}

function findRootPath(files: Record<string, Uint8Array>): string {
  const rels = files["_rels/.rels"];
  if (rels) {
    const xml = strFromU8(rels);
    const re = /<(?:[\w.-]+:)?Relationship\b([^>]*)>/g;
    for (let m = re.exec(xml); m; m = re.exec(xml)) {
      const type = attr(m[1], "Type") ?? "";
      const target = attr(m[1], "Target");
      if (target && /\/3dmodel$/.test(type)) return normalisePath(target);
    }
  }
  if (files["3D/3dmodel.model"]) return "3D/3dmodel.model";
  const any = Object.keys(files).find((name) => name.toLowerCase().endsWith(".model"));
  if (!any) throw new Error("That 3MF has no model inside it.");
  return any;
}

/** Parse a 3MF archive into one merged, non-indexed geometry. See the header for the triangle order. */
export function parse3mf(data: ArrayBuffer): LoadedModel {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(new Uint8Array(data), {
      filter: (file) => /\.(model|rels)$/i.test(file.name),
    });
  } catch {
    throw new Error("That file doesn't open as a 3MF (it isn't a zip).");
  }
  const rootPath = findRootPath(files);

  const parsed = new Map<string, ModelFile>();
  const fileAt = (path: string): ModelFile => {
    let file = parsed.get(path);
    if (!file) {
      const bytes = files[path] ?? files[Object.keys(files).find((name) => name.toLowerCase() === path.toLowerCase()) ?? ""];
      if (!bytes) throw new Error(`The 3MF points at ${path}, which isn't in the archive.`);
      file = parseModelFile(strFromU8(bytes));
      parsed.set(path, file);
    }
    return file;
  };

  const root = fileAt(rootPath);
  const build = root.build.length
    ? root.build
    : // No build section: show every top-level object of the root, untransformed.
      [...root.objects.keys()].map((objectId) => ({ objectId, path: undefined, transform: new Matrix4() }));

  // Walk once to collect mesh instances in order, so the output can be sized up front.
  type Instance = { mesh: MeshObject; path: string; matrix: Matrix4; buildItem: number; name?: string };
  const instances: Instance[] = [];
  const walk = (path: string, objectId: string, matrix: Matrix4, buildItem: number, depth: number, wrapperName?: string) => {
    if (depth > 32) throw new Error("The 3MF's components loop back on themselves.");
    const object = fileAt(path).objects.get(objectId);
    if (!object) throw new Error(`The 3MF refers to object ${objectId}, which isn't there.`);
    if (object.kind === "mesh") {
      instances.push({ mesh: object, path, matrix, buildItem, name: object.name ?? wrapperName });
      return;
    }
    for (const component of object.components) {
      walk(
        component.path ?? path,
        component.objectId,
        matrix.clone().multiply(component.transform),
        buildItem,
        depth + 1,
        object.name ?? wrapperName,
      );
    }
  };
  build.forEach((item, index) => walk(item.path ?? rootPath, item.objectId, item.transform, index, 0));

  const triangleTotal = instances.reduce((sum, instance) => sum + instance.mesh.triangles.length / 3, 0);
  if (triangleTotal === 0) throw new Error("That 3MF has no triangles in it.");

  const positions = new Float32Array(triangleTotal * 9);
  const parts: ModelPart[] = [];
  const scale = root.unit;
  let cursor = 0;
  for (const instance of instances) {
    const { vertices, triangles } = instance.mesh;
    const e = instance.matrix.elements;
    // A mirroring transform turns the winding inside out; swap two corners to keep normals outward.
    const mirrored = instance.matrix.determinant() < 0;
    parts.push({
      objectId: instance.mesh.id,
      path: instance.path,
      name: instance.name,
      buildItem: instance.buildItem,
      triangleStart: cursor / 9,
      triangleCount: triangles.length / 3,
    });
    for (let t = 0; t < triangles.length; t += 3) {
      for (let corner = 0; corner < 3; corner += 1) {
        const v = triangles[t + (mirrored && corner > 0 ? 3 - corner : corner)] * 3;
        const x = vertices[v];
        const y = vertices[v + 1];
        const z = vertices[v + 2];
        // applyMatrix4 for an affine matrix, inlined for big meshes.
        positions[cursor] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * scale;
        positions[cursor + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) * scale;
        positions[cursor + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) * scale;
        cursor += 3;
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  return finishGeometry(geometry, parts);
}
