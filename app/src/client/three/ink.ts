import { Color, DoubleSide, BackSide, NotEqualStencilFunc, ReplaceStencilOp, BufferAttribute, Group, Mesh, ShaderMaterial, Vector2, type BufferGeometry, type Object3D, type WebGLRenderer } from "three";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";

/*
 * Models drawn like a clean product render: soft studio light in the
 * plastic's own colour, a thin line round the outside and along sharp edges
 * in a darker shade of that colour. Picked models get an orange line (the
 * app's main colour); ones that don't fit turn red.
 */

const INK = "#1b1a2e";
const PICKED = "#f2552c";
const WRONG = "#d64545";
/** Edges sharper than this get a line; anything flatter shades as one curve. */
const CREASE = Math.cos((34 * Math.PI) / 180);

type Prepared = { creases: LineSegmentsGeometry | null };
const prepared = new WeakMap<BufferGeometry, Prepared>();

/**
 * Get a loaded model ready to be drawn. Models come as loose triangles, so
 * this finds which corners touch, then gives the geometry normals that are
 * smooth across curves (`normal`), normals that agree at every corner so the
 * outline has no gaps (`around`), and the list of sharp edges. Triangles keep
 * their order. Done once per geometry.
 */
export function prepareInk(geometry: BufferGeometry): Prepared {
  const done = prepared.get(geometry);
  if (done) return done;

  const p = geometry.getAttribute("position").array;
  const corners = p.length / 3;
  const triangles = Math.floor(corners / 3);

  // Same place (to a micron-ish grid) = same corner. Open-addressed hash table.
  let bits = 4;
  while (1 << bits < corners * 1.6) bits += 1;
  const mask = (1 << bits) - 1;
  const table = new Int32Array(1 << bits).fill(-1);
  const same = new Int32Array(corners);
  const grid = new Int32Array(corners * 3);
  for (let i = 0; i < corners * 3; i += 1) grid[i] = Math.round(p[i]! * 1000);
  for (let v = 0; v < corners; v += 1) {
    const x = grid[v * 3]!;
    const y = grid[v * 3 + 1]!;
    const z = grid[v * 3 + 2]!;
    let slot = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & mask;
    for (;;) {
      const other = table[slot]!;
      if (other < 0) {
        table[slot] = v;
        same[v] = v;
        break;
      }
      if (grid[other * 3] === x && grid[other * 3 + 1] === y && grid[other * 3 + 2] === z) {
        same[v] = other;
        break;
      }
      slot = (slot + 1) & mask;
    }
  }

  // Face normals: unit for angles, area-weighted for averaging.
  const unit = new Float32Array(triangles * 3);
  const weighted = new Float32Array(triangles * 3);
  for (let t = 0; t < triangles; t += 1) {
    const i = t * 9;
    const ux = p[i + 3]! - p[i]!;
    const uy = p[i + 4]! - p[i + 1]!;
    const uz = p[i + 5]! - p[i + 2]!;
    const vx = p[i + 6]! - p[i]!;
    const vy = p[i + 7]! - p[i + 1]!;
    const vz = p[i + 8]! - p[i + 2]!;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz) || 1;
    weighted.set([nx, ny, nz], t * 3);
    unit.set([nx / length, ny / length, nz / length], t * 3);
  }

  // Corners at the same place, as linked lists.
  const next = new Int32Array(corners).fill(-1);
  const head = new Int32Array(corners).fill(-1);
  for (let v = 0; v < triangles * 3; v += 1) {
    next[v] = head[same[v]!]!;
    head[same[v]!] = v;
  }

  const normal = new Float32Array(corners * 3);
  const around = new Float32Array(corners * 3);
  for (let v = 0; v < triangles * 3; v += 1) {
    const f = Math.floor(v / 3) * 3;
    let sx = 0;
    let sy = 0;
    let sz = 0;
    let ax = 0;
    let ay = 0;
    let az = 0;
    for (let o = head[same[v]!]!; o >= 0; o = next[o]!) {
      const g = Math.floor(o / 3) * 3;
      ax += unit[g]!;
      ay += unit[g + 1]!;
      az += unit[g + 2]!;
      if (unit[f]! * unit[g]! + unit[f + 1]! * unit[g + 1]! + unit[f + 2]! * unit[g + 2]! >= CREASE) {
        sx += weighted[g]!;
        sy += weighted[g + 1]!;
        sz += weighted[g + 2]!;
      }
    }
    const s = Math.hypot(sx, sy, sz) || 1;
    const a = Math.hypot(ax, ay, az) || 1;
    normal.set([sx / s, sy / s, sz / s], v * 3);
    around.set([ax / a, ay / a, az / a], v * 3);
  }
  geometry.setAttribute("normal", new BufferAttribute(normal, 3));
  geometry.setAttribute("around", new BufferAttribute(around, 3));

  // Sharp edges: two faces meeting at an angle, or an edge with only one face.
  const open = new Map<number, number>();
  const lines: number[] = [];
  const add = (a: number, b: number) => lines.push(p[a * 3]!, p[a * 3 + 1]!, p[a * 3 + 2]!, p[b * 3]!, p[b * 3 + 1]!, p[b * 3 + 2]!);
  for (let t = 0; t < triangles; t += 1) {
    for (let k = 0; k < 3; k += 1) {
      const a = same[t * 3 + k]!;
      const b = same[t * 3 + ((k + 1) % 3)]!;
      if (a === b) continue;
      const key = a < b ? a * corners + b : b * corners + a;
      const other = open.get(key);
      if (other === undefined) {
        open.set(key, t);
        continue;
      }
      open.delete(key);
      const f = t * 3;
      const g = other * 3;
      if (unit[f]! * unit[g]! + unit[f + 1]! * unit[g + 1]! + unit[f + 2]! * unit[g + 2]! < CREASE) add(a, b);
    }
  }
  for (const key of open.keys()) add(Math.floor(key / corners), key % corners);

  // A model that is all creases (a scan, a screw thread) would drown in ink.
  const count = lines.length / 6;
  const creases = count > 0 && count < 60_000 ? new LineSegmentsGeometry().setPositions(lines) : null;
  const result = { creases };
  prepared.set(geometry, result);
  geometry.addEventListener("dispose", () => {
    creases?.dispose();
    prepared.delete(geometry);
  });
  return result;
}

/** Black plastic is drawn as dark grey, or its shading and edges would vanish. */
export function drawnColour(hex: string): Color {
  const c = new Color(hex);
  const { r, g, b } = c.clone().convertLinearToSRGB();
  const light = 0.299 * r + 0.587 * g + 0.114 * b;
  if (light < 0.34) c.lerp(new Color("#8d8d9c"), 0.52 - light);
  return c;
}

/** The line colour for a model: a deep shade of its own plastic, never pure black. */
function edgeColour(hex: string): Color {
  return drawnColour(hex).multiplyScalar(0.38).lerp(new Color(INK), 0.3);
}

function tones(colour: string) {
  return new ShaderMaterial({
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1.5,
    polygonOffsetUnits: 1.5,
    uniforms: { colour: { value: drawnColour(colour) }, warn: { value: 0 }, scale: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      void main() {
        vNormal = normalMatrix * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 colour;
      uniform float warn;
      uniform float scale;
      varying vec3 vNormal;
      void main() {
        vec3 n = normalize(vNormal);
        if (!gl_FrontFacing) n = -n;
        // A key light over the viewer's left shoulder, a soft fill from the right, whichever way the model turns.
        vec3 key = normalize(vec3(-0.45, 0.78, 0.55));
        vec3 fill = normalize(vec3(0.7, -0.15, 0.7));
        float k = max(dot(n, key), 0.0);
        float f = max(dot(n, fill), 0.0);
        vec3 base = mix(colour, vec3(0.84, 0.27, 0.27), warn);
        float light = 0.46 + 0.46 * k + 0.14 * f;
        float sheen = pow(max(dot(n, normalize(key + vec3(0.0, 0.0, 1.0))), 0.0), 28.0) * 0.16;
        gl_FragColor = vec4(base * light + sheen, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

function outline(width: number) {
  return new ShaderMaterial({
    side: BackSide,
    uniforms: { ink: { value: new Color(INK) }, width: { value: width }, size: { value: new Vector2(1, 1) } },
    vertexShader: /* glsl */ `
      attribute vec3 around;
      uniform float width;
      uniform vec2 size;
      void main() {
        vec4 at = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        vec2 out2 = (projectionMatrix * vec4(normalMatrix * around, 0.0)).xy * size;
        float len = length(out2);
        if (len > 0.0001) at.xy += (out2 / len) * width * 2.0 / size * at.w;
        gl_Position = at;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 ink;
      void main() {
        gl_FragColor = vec4(ink, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** A soft flat shadow, thrown across the bed. It slides away as the model lifts. */
export function makeShadow(geometry: BufferGeometry): Mesh<BufferGeometry, ShaderMaterial> {
  const shadow = new Mesh(
    geometry,
    new ShaderMaterial({
      transparent: true,
      side: DoubleSide,
      // Each spot is darkened once, however many triangles lie over it. Needs a canvas with a stencil.
      depthWrite: false,
      stencilWrite: true,
      stencilRef: 1,
      stencilFunc: NotEqualStencilFunc,
      stencilZPass: ReplaceStencilOp,
      vertexShader: /* glsl */ `
        void main() {
          vec4 at = modelMatrix * vec4(position, 1.0);
          at.xy += max(at.z, 0.0) * vec2(0.34, 0.2);
          at.z = 0.3;
          gl_Position = projectionMatrix * viewMatrix * at;
        }`,
      fragmentShader: /* glsl */ `
        void main() {
          gl_FragColor = vec4(0.11, 0.1, 0.18, 0.12);
        }`,
    }),
  );
  shadow.raycast = () => {};
  shadow.frustumCulled = false;
  return shadow;
}

export type InkModel = {
  /** Holds the meshes. Position and turn this, or put it in a group. */
  object: Group;
  /** The mesh to point at: its triangles are in the file's order. */
  body: Mesh;
  setColour(hex: string): void;
  /** plain, picked (a thick pink line), or wrong (red). */
  setLook(look: "plain" | "picked" | "wrong"): void;
  /** Free this model's materials. The geometry belongs to the load cache. */
  dispose(): void;
};

const LINE = 1.5;

/** One drawn model. Many can share a geometry, so copies are cheap. */
export function makeInkModel(geometry: BufferGeometry, colour: string): InkModel {
  const { creases } = prepareInk(geometry);
  const fill = tones(colour);
  const ink = outline(LINE);
  ink.uniforms.ink!.value.copy(edgeColour(colour));
  const body = new Mesh(geometry, fill);
  const shell = new Mesh(geometry, ink);
  shell.raycast = () => {};
  const object = new Group();
  object.add(shell, body);

  const buffer = new Vector2();
  // Line widths are in screen pixels, whatever the canvas size and sharpness.
  const measure = (gl: WebGLRenderer) => {
    gl.getDrawingBufferSize(buffer);
    const ratio = gl.getPixelRatio();
    ink.uniforms.size!.value.copy(buffer).divideScalar(ratio);
    fill.uniforms.scale!.value = ratio;
  };
  body.onBeforeRender = (gl) => measure(gl);
  shell.onBeforeRender = (gl) => measure(gl);

  let line: LineMaterial | null = null;
  if (creases) {
    line = new LineMaterial({ color: edgeColour(colour), linewidth: 1, transparent: true, opacity: 0.6 });
    const edges = new LineSegments2(creases, line);
    edges.raycast = () => {};
    object.add(edges);
  }

  let current = colour;
  let look: "plain" | "picked" | "wrong" = "plain";
  const paint = () => {
    ink.uniforms.width!.value = look === "plain" ? LINE : LINE * 2.2;
    ink.uniforms.ink!.value.copy(look === "plain" ? edgeColour(current) : new Color(look === "picked" ? PICKED : WRONG));
    fill.uniforms.warn!.value = look === "wrong" ? 0.8 : 0;
  };

  return {
    object,
    body,
    setColour: (hex) => {
      current = hex;
      fill.uniforms.colour!.value.copy(drawnColour(hex));
      line?.color.copy(edgeColour(hex));
      paint();
    },
    setLook: (next) => {
      look = next;
      paint();
    },
    dispose: () => {
      fill.dispose();
      ink.dispose();
      line?.dispose();
    },
  };
}

/** Free everything drawn under an object that this file did not make (planes, textures). */
export function disposeTree(root: Object3D) {
  root.traverse((node) => {
    if (node instanceof Mesh && node.userData.own) {
      node.geometry.dispose();
      node.material.map?.dispose();
      node.material.dispose();
    }
  });
}

