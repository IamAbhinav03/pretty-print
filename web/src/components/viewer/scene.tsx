"use client";

import { useEffect, useMemo, useState, type ComponentProps } from "react";
import { useThree } from "@react-three/fiber";
import {
  Vector3,
  BoxGeometry,
  CanvasTexture,
  Color,
  EdgesGeometry,
  SRGBColorSpace,
  type BufferGeometry,
} from "three";
import type { PlateRect, PrinterBed } from "@/lib/geometry/printers";
import type { Bounds, Vec3 } from "@/lib/geometry/types";
import type { ViewerTokens } from "./tokens";

/*
 * Pieces both viewers share. Everything here is in slicer space (Z up, mm);
 * the canvases set the camera's up to +Z (see lib/geometry/coords.ts).
 */

/** Vertical field of view of both viewers, degrees. */
export const FOV = 35;

/**
 * Point the camera at `target` from `direction`, close enough that a sphere of
 * `radius` fills the view. Runs when the target or radius changes, not on
 * resize, so a resize keeps the user's view.
 */
export function Framing({ target, radius, direction }: { target: Vec3; radius: number; direction: Vec3 }) {
  const get = useThree((state) => state.get);
  const [tx, ty, tz] = target;
  const [dx, dy, dz] = direction;
  useEffect(() => {
    const { camera, size, invalidate } = get();
    const aspect = size.width / Math.max(1, size.height);
    const halfFov = (FOV * Math.PI) / 360;
    // Fit the sphere in the narrower of the two directions.
    const fit = aspect < 1 ? Math.atan(Math.tan(halfFov) * aspect) : halfFov;
    const distance = (radius / Math.sin(fit)) * 1.25;
    camera.position.set(tx, ty, tz).addScaledVector(new Vector3(dx, dy, dz).normalize(), distance);
    camera.near = Math.max(0.1, distance / 200);
    camera.far = distance * 40 + 2000;
    camera.lookAt(tx, ty, tz);
    camera.updateProjectionMatrix();
    invalidate();
  }, [get, tx, ty, tz, dx, dy, dz, radius]);
  return null;
}

/** Hemisphere fill, a warm key from the front left, a cool rim from behind. Tuned for NoToneMapping (`flat`). */
export function Lights() {
  return (
    <>
      <hemisphereLight args={["#ffffff", "#6b747c", 0.75]} position={[0, 0, 1]} />
      <directionalLight color="#fffaf2" intensity={0.8} position={[-0.55, -1, 1.3]} />
      <directionalLight color="#dfe6ee" intensity={0.5} position={[0.9, 1.1, 0.5]} />
    </>
  );
}

/** How much plate shows around the printable area, in mm. */
export const PLATE_MARGIN = 6;
const PX_PER_MM = 5;

function hatch(ctx: CanvasRenderingContext2D, rect: PlateRect, toPx: (x: number, y: number) => [number, number], colour: string, spacing: number, width: number) {
  const [x0, y0] = toPx(rect[0], rect[3]);
  const [x1, y1] = toPx(rect[2], rect[1]);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, x1 - x0, y1 - y0);
  ctx.clip();
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  const span = x1 - x0 + (y1 - y0);
  for (let d = -span; d < span; d += spacing) {
    ctx.beginPath();
    ctx.moveTo(x0 + d, y1);
    ctx.lineTo(x0 + d + (y1 - y0), y0);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.setLineDash([width * 4, width * 3]);
  ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
  ctx.setLineDash([]);
}

/** Draw the plate: cream, a 10 mm grid, a keyline, hatched zones and the printer's name. */
function drawPlate(canvas: HTMLCanvasElement, bed: PrinterBed, tokens: ViewerTokens) {
  const m = PLATE_MARGIN;
  const s = PX_PER_MM;
  const W = bed.width + 2 * m;
  const D = bed.depth + 2 * m;
  canvas.width = Math.round(W * s);
  canvas.height = Math.round(D * s);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  // Plate mm (origin at the printable area's front-left) to canvas px (origin top-left).
  const toPx = (x: number, y: number): [number, number] => [(x + m) * s, (bed.depth + m - y) * s];

  ctx.fillStyle = tokens.cream2;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const [ax, ay] = toPx(0, bed.depth);
  const aw = bed.width * s;
  const ad = bed.depth * s;
  ctx.fillStyle = tokens.cream;
  ctx.fillRect(ax, ay, aw, ad);

  // Grid: 10 mm lines, every fifth one darker.
  for (let x = 0; x <= bed.width; x += 10) {
    const major = x % 50 === 0;
    ctx.strokeStyle = major ? "rgba(34, 26, 20, 0.22)" : "rgba(34, 26, 20, 0.09)";
    ctx.lineWidth = (major ? 0.45 : 0.28) * s;
    const [px] = toPx(x, 0);
    ctx.beginPath();
    ctx.moveTo(px, ay);
    ctx.lineTo(px, ay + ad);
    ctx.stroke();
  }
  for (let y = 0; y <= bed.depth; y += 10) {
    const major = y % 50 === 0;
    ctx.strokeStyle = major ? "rgba(34, 26, 20, 0.22)" : "rgba(34, 26, 20, 0.09)";
    ctx.lineWidth = (major ? 0.45 : 0.28) * s;
    const [, py] = toPx(0, y);
    ctx.beginPath();
    ctx.moveTo(ax, py);
    ctx.lineTo(ax + aw, py);
    ctx.stroke();
  }

  // Zones, clipped to the plate (the H2C's runs past the back edge).
  const clip = (r: PlateRect): PlateRect => [
    Math.max(r[0], -m),
    Math.max(r[1], -m),
    Math.min(r[2], bed.width + m),
    Math.min(r[3], bed.depth + m),
  ];
  for (const zone of bed.keepClearAreas) hatch(ctx, clip(zone), toPx, "rgba(85, 72, 62, 0.45)", 2.6 * s, 0.35 * s);
  for (const zone of bed.excludeAreas) hatch(ctx, clip(zone), toPx, tokens.cherry, 2 * s, 0.5 * s);

  // Keyline round the printable area.
  ctx.strokeStyle = tokens.ink;
  ctx.lineWidth = 1.1 * s;
  ctx.strokeRect(ax, ay, aw, ad);

  // Name, front left; size, front right. Mono, uppercase, like the labels.
  const text = 6 * s;
  ctx.font = `700 ${text}px ${tokens.fontMono}`;
  ctx.fillStyle = tokens.ink3;
  ctx.textBaseline = "alphabetic";
  const [nx, ny] = toPx(5, 5);
  ctx.textAlign = "left";
  ctx.fillText(bed.name.toUpperCase(), nx, ny);
  const [sx] = toPx(bed.width - 5, 5);
  ctx.textAlign = "right";
  ctx.fillText(`${bed.width} × ${bed.depth} MM`, sx, ny);
}

/** The build plate: a textured top on a thin slab, printable area from (0,0) to (width, depth). */
export function BuildPlate({ bed, tokens }: { bed: PrinterBed; tokens: ViewerTokens }) {
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);
  const [canvas] = useState(() => document.createElement("canvas"));
  const texture = useMemo(() => {
    drawPlate(canvas, bed, tokens);
    const t = new CanvasTexture(canvas);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = gl.capabilities.getMaxAnisotropy();
    return t;
  }, [canvas, bed, tokens, gl]);

  useEffect(() => {
    let live = true;
    // The label font may still be on its way; redraw once it lands.
    document.fonts?.load(`700 20px ${tokens.fontMono}`).then(() => {
      if (!live) return;
      drawPlate(canvas, bed, tokens);
      texture.needsUpdate = true;
      invalidate();
    }, () => {});
    return () => {
      live = false;
      texture.dispose();
    };
  }, [texture, canvas, bed, tokens, invalidate]);

  const W = bed.width + 2 * PLATE_MARGIN;
  const D = bed.depth + 2 * PLATE_MARGIN;
  const slab = useMemo(() => new BoxGeometry(W, D, 4), [W, D]);
  const slabEdges = useMemo(() => new EdgesGeometry(slab), [slab]);
  useEffect(
    () => () => {
      slab.dispose();
      slabEdges.dispose();
    },
    [slab, slabEdges],
  );

  return (
    <group position={[bed.width / 2, bed.depth / 2, 0]}>
      <mesh renderOrder={-1}>
        <planeGeometry args={[W, D]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      <group position={[0, 0, -2.05]}>
        <mesh geometry={slab} dispose={null}>
          <meshBasicMaterial color={tokens.chrome} toneMapped={false} />
        </mesh>
        <lineSegments geometry={slabEdges} dispose={null}>
          <lineBasicMaterial color={tokens.ink} />
        </lineSegments>
      </group>
    </group>
  );
}

/** Is a colour dark enough that ink edges would vanish on it? */
function isDark(colour: string) {
  const c = new Color();
  try {
    c.setStyle(colour);
  } catch {
    return false;
  }
  const { r, g, b } = c.clone().convertLinearToSRGB();
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.28;
}

/** Edges are skipped past this many triangles: EdgesGeometry gets slow and the lines turn to noise. */
export const EDGE_LIMIT = 200_000;

export type ModelLook = "plain" | "selected" | "warning";

type MeshProps = Omit<ComponentProps<"mesh">, "geometry" | "material" | "children">;

/**
 * The model in its wish colour, matte, with a thin keyline on its creases.
 * The geometry belongs to the load cache, so it is never disposed here.
 */
export function ModelMesh({
  geometry,
  triangles,
  colour,
  tokens,
  look = "plain",
  ...meshProps
}: MeshProps & {
  geometry: BufferGeometry;
  triangles: number;
  colour: string;
  tokens: ViewerTokens;
  look?: ModelLook;
}) {
  const edges = useMemo(() => (triangles <= EDGE_LIMIT ? new EdgesGeometry(geometry, 30) : null), [geometry, triangles]);
  useEffect(() => () => edges?.dispose(), [edges]);
  const dark = useMemo(() => isDark(colour), [colour]);
  const edgeColour = look === "warning" ? tokens.cherryDk : look === "selected" ? tokens.aquaDk : dark ? tokens.chrome : tokens.ink;
  const emissive = look === "warning" ? tokens.cherry : look === "selected" ? tokens.aqua : "#000000";

  return (
    <mesh geometry={geometry} dispose={null} {...meshProps}>
      <meshStandardMaterial
        color={colour}
        roughness={0.6}
        metalness={0.05}
        emissive={emissive}
        emissiveIntensity={look === "warning" ? 0.22 : look === "selected" ? 0.06 : 0}
        polygonOffset
        polygonOffsetFactor={1}
        polygonOffsetUnits={1}
      />
      {edges && (
        <lineSegments geometry={edges} dispose={null} raycast={() => null}>
          <lineBasicMaterial color={edgeColour} transparent opacity={look === "plain" ? 0.35 : 0.9} />
        </lineSegments>
      )}
    </mesh>
  );
}

/** A rectangle drawn on the plate under a model's bbox. */
export function Footprint({ bounds, colour }: { bounds: Bounds; colour: string }) {
  const [x0, y0] = bounds.min;
  const [x1, y1] = bounds.max;
  const points = useMemo(
    () => new Float32Array([x0, y0, 0.15, x1, y0, 0.15, x1, y1, 0.15, x0, y1, 0.15]),
    [x0, y0, x1, y1],
  );
  return (
    <lineLoop raycast={() => null}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[points, 3]} />
      </bufferGeometry>
      <lineBasicMaterial color={colour} />
    </lineLoop>
  );
}
