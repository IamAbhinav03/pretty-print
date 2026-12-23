import { OrbitControls } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { Matrix4, type Mesh, type PerspectiveCamera, type Vector3 } from "three";

import { BED_MARGIN, makeBed } from "@client/three/bed";
import { BED_VIEW, FOV, frame } from "@client/three/framing";
import { disposeTree, makeInkModel, makeShadow } from "@client/three/ink";
import { LetScroll } from "@client/three/let-scroll";
import { usePrintOptions } from "@client/lib/api";
import type { PlateDetail } from "@shared/api";
import { colourOf } from "@shared/filaments";
import type { PrinterBed } from "@shared/geometry/printers";

import { modelColour } from "../plate-builder/choices";
import { thingsOn, type Thing } from "../plates/draw-plate";

/** Not printed yet: the spools on the printer now say what it will print with. */
const AHEAD = new Set(["draft", "slicing", "ready", "failed"]);

/**
 * The plate with every copy where it prints, in its part's colour, to turn
 * round and look at. Loaded lazily: it pulls in three.js.
 */
export default function BedView({ plate, onReady, onFail }: { plate: PlateDetail; onReady: () => void; onFail: (error: unknown) => void }) {
  const [things, setThings] = useState<Thing[] | null>(null);
  // A new revision is a new layout; anything else (status, progress) leaves the objects where they are.
  const layout = `${plate.code}:${plate.revision}:${plate.objectCount}`;
  useEffect(() => {
    let live = true;
    thingsOn(plate).then(
      (t) => live && setThings(t),
      (e: unknown) => live && onFail(e),
    );
    return () => {
      live = false;
    };
  }, [layout]);

  // Drawn in the filament it prints with (a colour picked, or the spool on its nozzle), not the colour asked for.
  const options = usePrintOptions();
  const printer = options.data?.find((p) => p.code === plate.printer.code);
  const colourId = colourOf(plate.filament, plate.colourName)?.id ?? null;
  const colour = printer ? modelColour(AHEAD.has(plate.status) ? printer : { ...printer, trays: [] }, plate, colourId, plate.colourHex) : plate.colourHex;

  if (!things) return null;
  return (
    <BedCanvas bed={plate.printer.bed} onReady={onReady}>
      {things.map((thing) => (
        <Copy key={thing.key} thing={{ ...thing, colour }} />
      ))}
    </BedCanvas>
  );
}

function Copy({ thing: { model, matrix, colour } }: { thing: Thing }) {
  const invalidate = useThree((s) => s.invalidate);
  const [ink, shadow] = useMemo(() => [makeInkModel(model.geometry, "#ffffff"), makeShadow(model.geometry)] as const, [model]);
  const place = useMemo(() => new Matrix4().fromArray(matrix), [matrix]);
  useEffect(
    () => () => {
      ink.dispose();
      shadow.material.dispose();
    },
    [ink, shadow],
  );
  useLayoutEffect(() => {
    ink.setColour(colour);
    invalidate();
  }, [ink, colour, invalidate]);
  return (
    <group matrix={place} matrixAutoUpdate={false}>
      <primitive object={ink.object} dispose={null} />
      <primitive object={shadow} dispose={null} />
    </group>
  );
}

/**
 * A printer's bed you can turn round and zoom into. Models go inside in
 * slicer space: millimetres, Z up, front-left corner at the origin. A finger
 * moving up or down still scrolls the page past it.
 */
function BedCanvas({ bed, onReady, children }: { bed: PrinterBed; onReady?: () => void; children: ReactNode }) {
  return (
    <Canvas flat gl={{ stencil: true }} dpr={[1, 2]} frameloop="demand" camera={{ fov: FOV, up: [0, 0, 1] }}>
      <Bed bed={bed} onReady={onReady} />
      <View bed={bed} />
      <LetScroll />
      {children}
    </Canvas>
  );
}

function Bed({ bed, onReady }: { bed: PrinterBed; onReady?: () => void }) {
  const [mesh, setMesh] = useState<Mesh | null>(null);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    let live = true;
    let made: Mesh | null = null;
    void makeBed(bed).then((m) => {
      made = m;
      if (live) {
        setMesh(m);
        invalidate();
        onReady?.();
      } else disposeTree(m);
    });
    return () => {
      live = false;
      if (made) disposeTree(made);
    };
  }, [bed, invalidate]);
  return mesh && <primitive object={mesh} dispose={null} />;
}

function View({ bed }: { bed: PrinterBed }) {
  const get = useThree((s) => s.get);
  const invalidate = useThree((s) => s.invalidate);
  // Null at first: the controls only turn up once they have drawn, and they look where we say from then on.
  const controls = useThree((s) => s.controls) as { target?: Vector3; update?: () => void } | null;
  // Turning the phone sideways changes what fits; small resizes should not undo the person's own view.
  const tall = useThree((s) => s.size.width < s.size.height);

  useLayoutEffect(() => {
    const { camera } = get();
    const at = frame(camera as PerspectiveCamera, { min: [-BED_MARGIN, -BED_MARGIN, 0], max: [bed.width + BED_MARGIN, bed.depth + BED_MARGIN, 10] }, BED_VIEW, 1.05);
    // Turn round a point on the bed itself, not one floating over it.
    const sight = at.clone().sub(camera.position);
    at.addScaledVector(sight, -at.z / sight.z);
    controls?.target?.copy(at);
    controls?.update?.();
    invalidate();
  }, [bed, tall, get, invalidate, controls]);

  return <OrbitControls makeDefault enableZoom={false} enablePan={false} enableDamping dampingFactor={0.16} minDistance={60} maxDistance={2400} maxPolarAngle={Math.PI * 0.46} />;
}
