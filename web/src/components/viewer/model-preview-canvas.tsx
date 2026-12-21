"use client";

import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { Vector3 } from "three";
import { Button, ProgressBar, Spinner } from "@/components/ui";
import { SCENE_UP } from "@/lib/geometry/coords";
import { IDENTITY_QUAT, placeModel } from "@/lib/geometry/placement";
import { DEFAULT_PRINTER, PRINTER_BEDS, type PrinterBed } from "@/lib/geometry/printers";
import type { LoadedModel, Vec3 } from "@/lib/geometry/types";
import { formatSize } from "./format";
import { BuildPlate, Lights, ModelMesh } from "./scene";
import { prefersReducedMotion, readTokens, type ViewerTokens } from "./tokens";
import { useModel } from "./use-model";
import type { ModelPreviewProps } from "./model-preview";

const FOV = 35;

/** Point the camera at the model from the front right, a little above, close enough to fill the view. */
function Framing({ target, radius }: { target: Vec3; radius: number }) {
  const get = useThree((state) => state.get);
  useEffect(() => {
    const { camera, size } = get();
    const aspect = size.width / Math.max(1, size.height);
    const halfFov = (FOV * Math.PI) / 360;
    // Fit the sphere in the narrower of the two directions.
    const fit = aspect < 1 ? Math.atan(Math.tan(halfFov) * aspect) : halfFov;
    const distance = (radius / Math.sin(fit)) * 1.12;
    const direction = new Vector3(0.62, -1, 0.72).normalize();
    camera.position.set(target[0], target[1], target[2]).addScaledVector(direction, distance);
    camera.near = Math.max(0.1, distance / 200);
    camera.far = distance * 40 + 2000;
    camera.lookAt(target[0], target[1], target[2]);
    camera.updateProjectionMatrix();
    // Only for a new model, not on resize: resizing keeps the user's view.
  }, [get, target, radius]);
  return null;
}

function Scene({ model, colour, bed, tokens }: { model: LoadedModel; colour: string; bed: PrinterBed; tokens: ViewerTokens }) {
  const [spinning, setSpinning] = useState(() => !prefersReducedMotion());
  const placed = useMemo(
    () => placeModel(model, { rotation: IDENTITY_QUAT, position: [bed.width / 2, bed.depth / 2] }, undefined),
    [model, bed],
  );
  const target = placed.world.center;
  const radius = Math.max(12, Math.hypot(...placed.world.size) / 2);

  return (
    <>
      <Lights />
      <BuildPlate bed={bed} tokens={tokens} />
      <group position={placed.translation}>
        <ModelMesh
          geometry={model.geometry}
          triangles={model.triangleCount}
          colour={colour}
          tokens={tokens}
          position={placed.meshOffset}
        />
      </group>
      <Framing target={target} radius={radius} />
      <OrbitControls
        makeDefault
        target={target}
        enableDamping
        dampingFactor={0.12}
        autoRotate={spinning}
        autoRotateSpeed={1.4}
        onStart={() => setSpinning(false)}
        minDistance={radius * 0.6}
        maxDistance={Math.max(radius * 12, Math.hypot(bed.width, bed.depth) * 2)}
        maxPolarAngle={Math.PI * 0.6}
      />
    </>
  );
}

export function ModelPreviewFrame({ children }: { children: React.ReactNode }) {
  return <div className="absolute inset-0 flex flex-col items-center justify-center gap-[14px] p-[24px] text-center">{children}</div>;
}

export default function ModelPreviewCanvas({
  url,
  format,
  colour,
  printer = DEFAULT_PRINTER,
  fileName,
  onMeasured,
  onError,
}: ModelPreviewProps) {
  const state = useModel(url, format);
  const tokens = useMemo(() => readTokens(), []);
  const bed = PRINTER_BEDS[printer] ?? PRINTER_BEDS[DEFAULT_PRINTER];
  const model = state.status === "ready" ? state.model : null;
  const message = state.status === "error" ? state.message : null;

  const measured = useEffectEvent((loaded: LoadedModel) => {
    const [x, y, z] = loaded.bounds.size;
    onMeasured?.({ size: { x, y, z }, triangles: loaded.triangleCount });
  });
  const failed = useEffectEvent((text: string) => onError?.(text));
  useEffect(() => {
    if (model) measured(model);
  }, [model]);
  useEffect(() => {
    if (message) failed(message);
  }, [message]);

  if (state.status === "error") {
    return (
      <ModelPreviewFrame>
        <p className="font-mono text-[12px] font-bold uppercase tracking-[0.08em] text-cherry-dk">Couldn&apos;t show this model</p>
        <p className="max-w-[36ch] text-[15px] text-ink-2">{state.message}</p>
        <Button variant="ghost" size="sm" onClick={state.retry}>
          Try again
        </Button>
      </ModelPreviewFrame>
    );
  }

  if (state.status === "loading") {
    const { phase, fraction } = state.progress;
    return (
      <ModelPreviewFrame>
        {phase === "fetching" && fraction !== null ? (
          <ProgressBar value={fraction} label="Fetching the model" className="w-full max-w-[280px]" />
        ) : (
          <Spinner label={phase === "parsing" ? "Reading the mesh…" : "Fetching the model…"} />
        )}
      </ModelPreviewFrame>
    );
  }

  const size = formatSize(state.model.bounds.size);
  const [sx, sy, sz] = state.model.bounds.size;
  const fits =
    sz <= bed.height &&
    ((sx <= bed.width && sy <= bed.depth) || (sy <= bed.width && sx <= bed.depth));
  const shortName = printer in PRINTER_BEDS ? printer : DEFAULT_PRINTER;

  return (
    <>
      <div
        role="img"
        aria-label={`3D preview of ${fileName ?? "the model"}: ${size}${fits ? "" : `, larger than the ${shortName} build volume`}. Drag to orbit.`}
        className="absolute inset-0"
      >
        <Canvas
          flat
          dpr={[1, 2]}
          camera={{ up: SCENE_UP, fov: FOV, near: 0.5, far: 5000, position: [0, -300, 200] }}
          gl={{ antialias: true, preserveDrawingBuffer: false }}
          style={{ touchAction: "none" }}
        >
          <Scene model={state.model} colour={colour} bed={bed} tokens={tokens} />
        </Canvas>
      </div>
      <div className="pointer-events-none absolute bottom-[12px] left-[12px] flex flex-wrap items-center gap-[8px]">
        <span className="rounded-chip border-[2px] border-ink bg-porcelain px-[10px] py-[5px] font-mono text-[11.5px] font-bold uppercase tracking-[0.06em] text-ink">
          drag to orbit · {size}
        </span>
        {!fits && (
          <span className="rounded-chip border-[2px] border-ink bg-cherry-dk px-[10px] py-[5px] font-mono text-[11.5px] font-bold uppercase tracking-[0.06em] text-cream">
            too big for the {shortName}
          </span>
        )}
      </div>
    </>
  );
}
