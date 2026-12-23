import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LineSegments,
  Mesh,
  ShaderMaterial,
} from "three";

import { drawnColour } from "../ink";
import { COLOUR_OF_GROUP, FEATURES, GROUP_OF, type FeatureGroup } from "./features";
import type { Toolpaths } from "./parse";

/*
 * The sliced plate, drawn: every extrusion is one instance of a small bead
 * (a six-sided tube, flat on top), stretched from its start to its end in
 * the vertex shader from its width and layer height. One draw call for the
 * lot, however many there are.
 *
 * Which layers show, and how far through the top one, are uniforms: moving
 * a slider changes three numbers and nothing is rebuilt. Hidden segments
 * collapse to a point off screen.
 *
 * Marker look: flat tones (the top lightest, the sides darker, the
 * undersides darkest), and ink edges along each bead once you zoom in.
 */

const INK = new Color("#17142e");
const TOOLS = 16;

/* ---------- the bead ---------- */

/**
 * One bead from (0, …) to (1, …): `corner` is (along 0–1, across −1–1,
 * down 0–1), `face` says which side it is on, for its tone.
 * Faces: 0 top, 1 upper side, 2 lower side, 3 end cap.
 */
function bead(): BufferGeometry {
  // The cross-section, round from the top left: across, down.
  const ring: Array<[number, number]> = [
    [-0.62, 0],
    [0.62, 0],
    [1, 0.5],
    [0.62, 1],
    [-0.62, 1],
    [-1, 0.5],
  ];
  const corner: number[] = [];
  const face: number[] = [];
  const side: number[] = [];
  const index: number[] = [];
  const quad = (a: [number, number], b: [number, number], kind: number, lean: number) => {
    const at = corner.length / 3;
    for (const [u, [v, w]] of [
      [0, a],
      [1, a],
      [1, b],
      [0, b],
    ] as const) {
      corner.push(u, v, w);
      face.push(kind);
      // Top faces mark which edge each corner is on, for the ink lines.
      side.push(kind === 0 ? (v < 0 ? -1 : 1) : lean);
    }
    index.push(at, at + 1, at + 2, at, at + 2, at + 3);
  };
  // The four sides and the top; the underside never shows on a bed.
  quad(ring[0]!, ring[1]!, 0, 0);
  quad(ring[1]!, ring[2]!, 1, 1);
  quad(ring[2]!, ring[3]!, 2, 1);
  quad(ring[4]!, ring[5]!, 2, -1);
  quad(ring[5]!, ring[0]!, 1, -1);
  // End caps: a fan over the six corners, at each end.
  for (const u of [0, 1]) {
    const at = corner.length / 3;
    for (const [v, w] of ring) {
      corner.push(u, v, w);
      face.push(3);
      side.push(u === 0 ? -1 : 1);
    }
    for (let k = 1; k < 5; k += 1) index.push(at, at + (u === 0 ? k : k + 1), at + (u === 0 ? k + 1 : k));
  }
  const g = new BufferGeometry();
  g.setAttribute("corner", new BufferAttribute(new Float32Array(corner), 3));
  g.setAttribute("face", new BufferAttribute(new Float32Array(face), 1));
  g.setAttribute("side", new BufferAttribute(new Float32Array(side), 1));
  g.setIndex(index);
  return g;
}

const RANGE_GLSL = /* glsl */ `
  uniform float uMinLayer;
  uniform float uMaxLayer;
  uniform float uMaxOrder;
  bool outOfRange(float layer, float order) {
    return layer < uMinLayer - 0.5 || layer > uMaxLayer + 0.5 || (abs(layer - uMaxLayer) < 0.5 && order > uMaxOrder + 0.5);
  }
`;

function beadMaterial(featureColours: Color[], toolColours: Color[]) {
  return new ShaderMaterial({
    uniforms: {
      uMinLayer: { value: 0 },
      uMaxLayer: { value: 1e9 },
      uMaxOrder: { value: 1e9 },
      uHidden: { value: new Array(FEATURES.length).fill(0) },
      uFeatureColour: { value: featureColours },
      uToolColour: { value: toolColours },
      uByTool: { value: 0 },
      uByTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 corner;
      attribute float face;
      attribute float side;
      attribute vec3 aStart;
      attribute vec3 aEnd;
      attribute vec2 aShape;
      // Whole numbers: three binds Uint32 attributes as integers.
      attribute uint aLayer;
      attribute uint aOrder;
      attribute float aFeature;
      attribute float aTool;
      attribute float aHeat;
      uniform float uHidden[${FEATURES.length}];
      uniform vec3 uFeatureColour[${FEATURES.length}];
      uniform vec3 uToolColour[${TOOLS}];
      uniform float uByTool;
      uniform float uByTime;
      ${RANGE_GLSL}
      varying vec3 vColour;
      varying float vTone;
      varying float vSide;
      varying float vFace;

      // Quick layers blue, slow ones pink, as on the key.
      vec3 heat(float t) {
        vec3 a = vec3(0.184, 0.294, 1.0);
        vec3 b = vec3(0.0, 0.761, 0.627);
        vec3 c = vec3(1.0, 0.824, 0.247);
        vec3 d = vec3(1.0, 0.478, 0.102);
        vec3 e = vec3(1.0, 0.239, 0.498);
        t = clamp(t, 0.0, 1.0) * 4.0;
        return t < 1.0 ? mix(a, b, t) : t < 2.0 ? mix(b, c, t - 1.0) : t < 3.0 ? mix(c, d, t - 2.0) : mix(d, e, t - 3.0);
      }

      void main() {
        int feature = int(aFeature + 0.5);
        if (outOfRange(float(aLayer), float(aOrder)) || uHidden[feature] > 0.5) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        vec3 dir = aEnd - aStart;
        float len = length(dir);
        vec3 along = len > 1e-6 ? dir / len : vec3(1.0, 0.0, 0.0);
        vec3 flat2 = cross(vec3(0.0, 0.0, 1.0), along);
        vec3 across = dot(flat2, flat2) > 1e-8 ? normalize(flat2) : vec3(0.0, 1.0, 0.0);
        vec3 up = cross(along, across);
        float w = aShape.x;
        float h = max(aShape.y, 0.04);
        // Half a width past each end, so beads meet round corners.
        vec3 p = aStart + along * (corner.x * (len + w) - w * 0.5) + across * (corner.y * w * 0.5) - up * (corner.z * h);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);

        // Flat marker tones: the top lightest, then the upper sides, the lower sides, the ends.
        vec3 n = face < 0.5 ? up
          : face < 1.5 ? normalize(across * side + up)
          : face < 2.5 ? normalize(across * side - up)
          : along * side;
        float lit = dot(n, normalize(vec3(-0.45, -0.6, 0.66)));
        vTone = face < 0.5 ? 1.0 : face < 1.5 ? (lit > 0.25 ? 0.88 : 0.74) : face < 2.5 ? (lit > -0.2 ? 0.6 : 0.5) : 0.66;
        // Every other layer a shade darker, so the layers read even from far away.
        if (mod(float(aLayer), 2.0) > 0.5) vTone *= 0.9;
        int tool = int(aTool + 0.5);
        vColour = uByTime > 0.5 ? heat(aHeat) : uByTool > 0.5 ? uToolColour[tool < ${TOOLS} ? tool : 0] : uFeatureColour[feature];
        vSide = side;
        vFace = face;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColour;
      varying float vTone;
      varying float vSide;
      varying float vFace;
      void main() {
        vec3 colour = vColour * vTone;
        if (vFace < 0.5) {
          // Ink along both edges of the top, drawn only when a bead is wide enough on screen to hold it.
          float edge = abs(vSide);
          float px = fwidth(vSide);
          float line = smoothstep(1.0 - px * 1.6, 1.0 - px * 0.4, edge);
          float room = 1.0 - smoothstep(0.12, 0.35, px);
          colour = mix(colour, ${glslColour(INK)}, line * room * 0.55);
        }
        gl_FragColor = vec4(colour, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

const glslColour = (c: Color) => `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;

function travelMaterial() {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uMinLayer: { value: 0 }, uMaxLayer: { value: 1e9 }, uMaxOrder: { value: 1e9 } },
    vertexShader: /* glsl */ `
      attribute float aLayer;
      attribute float aOrder;
      ${RANGE_GLSL}
      void main() {
        if (outOfRange(aLayer, aOrder)) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      void main() {
        gl_FragColor = vec4(${glslColour(new Color("#2f4bff"))}, 0.32);
        #include <colorspace_fragment>
      }`,
  });
}

/* ---------- the drawing ---------- */

export type ColourMode = "feature" | "filament" | "time";

/** Layer times, quickest to slowest, for the "time" colours: the ends are the 2nd and 98th percentiles, so one odd layer does not wash the rest out. */
export function layerTimeRange(seconds: Float32Array): { min: number; max: number } {
  const sorted = Array.from(seconds).filter((v) => v > 0).sort((a, b) => a - b);
  if (!sorted.length) return { min: 0, max: 0 };
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))]!;
  return { min: at(0.02), max: at(0.98) };
}

/** The colours of the "time" key, quick to slow. */
export const HEAT_COLOURS = ["#2f4bff", "#00c2a0", "#ffd23f", "#ff7a1a", "#ff3d7f"];

export type ToolpathDrawing = {
  object: Group;
  /** Show layers min…max (from 0), and moves 0…maxOrder of the top one. */
  setRange(minLayer: number, maxLayer: number, maxOrder: number): void;
  setHidden(groups: ReadonlySet<FeatureGroup>): void;
  setColourMode(mode: ColourMode): void;
  setTravel(on: boolean): void;
  /** Where the nozzle is after a move: the end of move `order` in `layer`, or null. */
  positionAt(layer: number, order: number): [number, number, number] | null;
  dispose(): void;
};

/** `filamentColours` by T number; the plate's own colour when the file says none. */
export function makeToolpaths(t: Toolpaths, filamentColours: string[]): ToolpathDrawing {
  const x = t.extrusions;
  const geometry = new InstancedBufferGeometry();
  const base = bead();
  geometry.index = base.index;
  for (const name of ["corner", "face", "side"]) geometry.setAttribute(name, base.getAttribute(name));
  geometry.setAttribute("aStart", new InstancedBufferAttribute(x.start, 3));
  geometry.setAttribute("aEnd", new InstancedBufferAttribute(x.end, 3));
  geometry.setAttribute("aShape", new InstancedBufferAttribute(x.shape, 2));
  geometry.setAttribute("aLayer", new InstancedBufferAttribute(x.layer, 1));
  geometry.setAttribute("aOrder", new InstancedBufferAttribute(x.order, 1));
  geometry.setAttribute("aFeature", new InstancedBufferAttribute(x.feature, 1));
  geometry.setAttribute("aTool", new InstancedBufferAttribute(x.tool, 1));
  const { min: quick, max: slow } = layerTimeRange(t.layerSeconds);
  const heat = new Float32Array(x.count);
  const span = slow - quick;
  for (let i = 0; i < x.count; i += 1) heat[i] = span > 0 ? ((t.layerSeconds[x.layer[i]!] ?? quick) - quick) / span : 0;
  geometry.setAttribute("aHeat", new InstancedBufferAttribute(heat, 1));
  geometry.instanceCount = x.count;

  const featureColours = FEATURES.map((_, i) => new Color(COLOUR_OF_GROUP[GROUP_OF[i]!]));
  const toolColours = Array.from({ length: TOOLS }, (_, i) => drawnColour(filamentColours[i] ?? filamentColours[0] ?? "#9a94b8"));
  const beads = beadMaterial(featureColours, toolColours);
  const mesh = new Mesh(geometry, beads);
  mesh.frustumCulled = false;
  mesh.raycast = () => {};

  const object = new Group();
  object.add(mesh);

  // Travel lines are built the first time they are asked for.
  let travel: LineSegments<BufferGeometry, ShaderMaterial> | null = null;
  const travelLines = () => {
    const v = t.travels;
    const position = new Float32Array(v.count * 6);
    const layer = new Float32Array(v.count * 2);
    const order = new Float32Array(v.count * 2);
    for (let i = 0; i < v.count; i += 1) {
      position.set(v.start.subarray(i * 3, i * 3 + 3), i * 6);
      position.set(v.end.subarray(i * 3, i * 3 + 3), i * 6 + 3);
      layer[i * 2] = layer[i * 2 + 1] = v.layer[i]!;
      order[i * 2] = order[i * 2 + 1] = v.order[i]!;
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(position, 3));
    g.setAttribute("aLayer", new BufferAttribute(layer, 1));
    g.setAttribute("aOrder", new BufferAttribute(order, 1));
    const lines = new LineSegments(g, travelMaterial());
    lines.frustumCulled = false;
    lines.raycast = () => {};
    lines.renderOrder = 1;
    return lines;
  };

  const range = { min: 0, max: 1e9, order: 1e9 };
  const applyRange = (m: ShaderMaterial) => {
    m.uniforms.uMinLayer!.value = range.min;
    m.uniforms.uMaxLayer!.value = range.max;
    m.uniforms.uMaxOrder!.value = range.order;
  };

  /** The end of move (layer, order) in one sorted list, or -1. */
  const find = (layers: Uint32Array, orders: Uint32Array, count: number, layer: number, order: number) => {
    let lo = 0;
    let hi = count;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (layers[mid]! < layer || (layers[mid] === layer && orders[mid]! < order)) lo = mid + 1;
      else hi = mid;
    }
    return lo < count && layers[lo] === layer && orders[lo] === order ? lo : -1;
  };

  return {
    object,
    setRange(min, max, order) {
      range.min = min;
      range.max = max;
      range.order = order;
      applyRange(beads);
      if (travel) applyRange(travel.material);
    },
    setHidden(groups) {
      beads.uniforms.uHidden!.value = FEATURES.map((f) => (groups.has(f.group) ? 1 : 0));
    },
    setColourMode(mode) {
      beads.uniforms.uByTool!.value = mode === "filament" ? 1 : 0;
      beads.uniforms.uByTime!.value = mode === "time" ? 1 : 0;
    },
    setTravel(on) {
      if (on && !travel) {
        travel = travelLines();
        applyRange(travel.material);
        object.add(travel);
      }
      if (travel) travel.visible = on;
    },
    positionAt(layer, order) {
      const e = find(x.layer, x.order, x.count, layer, order);
      if (e >= 0) return [x.end[e * 3]!, x.end[e * 3 + 1]!, x.end[e * 3 + 2]!];
      const v = t.travels;
      const m = find(v.layer, v.order, v.count, layer, order);
      if (m >= 0) return [v.end[m * 3]!, v.end[m * 3 + 1]!, v.end[m * 3 + 2]!];
      return null;
    },
    dispose() {
      geometry.dispose();
      base.dispose();
      beads.dispose();
      travel?.geometry.dispose();
      travel?.material.dispose();
    },
  };
}
