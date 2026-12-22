import { OrbitControls } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import type { PerspectiveCamera } from "three";

import { FOV, MODEL_VIEW, frame } from "@client/three/framing";
import { makeInkModel } from "@client/three/ink";
import { LetScroll } from "@client/three/let-scroll";
import { useModel } from "@client/three/use-model";
import type { LoadedModel, ModelFormat } from "@shared/geometry/types";

import { Loopy } from "./loopy";

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * One model as a marker drawing you can turn round. It turns slowly by
 * itself until someone takes hold of it.
 */
export default function ModelDrawing({ url, format, colour, label, onLoaded, className = "" }: { url: string; format: ModelFormat; colour: string; /** What it is, for screen readers. */ label: string; onLoaded?: (model: LoadedModel) => void; className?: string }) {
  const state = useModel(url, format);
  const model = state.status === "ready" ? state.model : null;

  useEffect(() => {
    if (model) onLoaded?.(model);
    // Tell once per model, not every time the parent makes a new function.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model]);

  return (
    <div role="img" aria-label={`Drawing of ${label}`} className={`relative ${className}`}>
      {model ? (
        <Canvas flat dpr={[1, 2]} frameloop="demand" camera={{ fov: FOV, up: [0, 0, 1] }} className="cursor-grab active:cursor-grabbing">
          <Turntable model={model} colour={colour} />
        </Canvas>
      ) : state.status === "error" ? (
        <div className="grid size-full place-items-center content-center gap-3 p-4 text-center font-bold">
          <Loopy mood="sad" size={90} />
          {state.message}
        </div>
      ) : (
        <div className="grid size-full place-items-center">
          <Loopy mood="chewing" size={110} thread={colour} />
        </div>
      )}
    </div>
  );
}

function Turntable({ model, colour }: { model: LoadedModel; colour: string }) {
  const get = useThree((s) => s.get);
  const invalidate = useThree((s) => s.invalidate);
  const [held, setHeld] = useState(calm);
  const ink = useMemo(() => makeInkModel(model.geometry, "#ffffff"), [model]);
  useEffect(() => () => ink.dispose(), [ink]);
  useLayoutEffect(() => {
    ink.setColour(colour);
    invalidate();
  }, [ink, colour, invalidate]);
  const { center } = model.bounds;
  useLayoutEffect(() => {
    // Fit the circle it sweeps as it turns, so it never pokes out of the page.
    const [w, d, h] = model.bounds.size;
    const r = Math.hypot(w, d) / 2;
    frame(get().camera as PerspectiveCamera, { min: [center[0] - r * 0.86, center[1] - r * 0.86, center[2] - h / 2], max: [center[0] + r * 0.86, center[1] + r * 0.86, center[2] + h / 2] }, MODEL_VIEW, 1.08, true);
    invalidate();
  }, [model, get, invalidate, center]);
  return (
    <>
      <primitive object={ink.object} dispose={null} />
      <LetScroll />
      <OrbitControls makeDefault target={center} enablePan={false} enableZoom={false} autoRotate={!held} autoRotateSpeed={1.6} onStart={() => setHeld(true)} />
    </>
  );
}
