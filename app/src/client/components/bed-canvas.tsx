import { OrbitControls } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { Vector3, type Mesh, type PerspectiveCamera } from "three";

import { BED_MARGIN, makeBed } from "@client/three/bed";
import { BED_VIEW, FOV, frame } from "@client/three/framing";
import { disposeTree } from "@client/three/ink";
import { LetScroll } from "@client/three/let-scroll";
import type { PrinterBed } from "@shared/geometry/printers";

/**
 * A printer's bed, drawn on paper, that you can turn round and zoom into.
 * Put models inside it in slicer space: millimetres, Z up, front-left corner
 * at the origin.
 */
export function BedCanvas({
  bed,
  roomOnRight = 0,
  onEmptyClick,
  justLooking,
  onReady,
  children,
}: {
  bed: PrinterBed;
  /** Extra millimetres to keep in view beside the bed, for things that do not fit on it. */
  roomOnRight?: number;
  onEmptyClick?: () => void;
  /** Only for turning round: the page still scrolls past it. */
  justLooking?: boolean;
  /** The bed is drawn. */
  onReady?: () => void;
  children: ReactNode;
}) {
  return (
    <Canvas flat dpr={[1, 2]} frameloop="demand" camera={{ fov: FOV, up: [0, 0, 1] }} onPointerMissed={onEmptyClick}>
      <Bed bed={bed} onReady={onReady} />
      <View bed={bed} roomOnRight={roomOnRight} justLooking={justLooking} />
      {justLooking && <LetScroll />}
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
  }, [bed, invalidate]); // eslint-disable-line react-hooks/exhaustive-deps
  return mesh && <primitive object={mesh} dispose={null} />;
}

function View({ bed, roomOnRight, justLooking }: { bed: PrinterBed; roomOnRight: number; justLooking?: boolean }) {
  const get = useThree((s) => s.get);
  const invalidate = useThree((s) => s.invalidate);
  const target = useMemo(() => new Vector3(bed.width / 2, bed.depth / 2, 0), [bed]);
  // Turning the page sideways changes what fits; small resizes should not undo the person's own view.
  const tall = useThree((s) => s.size.width < s.size.height);

  useLayoutEffect(() => {
    const { camera, controls } = get();
    const at = frame(camera as PerspectiveCamera, { min: [-BED_MARGIN, -BED_MARGIN, 0], max: [bed.width + BED_MARGIN + roomOnRight, bed.depth + BED_MARGIN, 10] }, BED_VIEW, 1.05);
    // Turn round a point on the bed itself, not one floating over it.
    const sight = at.clone().sub(camera.position);
    at.addScaledVector(sight, -at.z / sight.z);
    target.copy(at);
    (controls as { target?: Vector3; update?: () => void } | null)?.target?.copy(at);
    (controls as { update?: () => void } | null)?.update?.();
    invalidate();
  }, [bed, roomOnRight, tall, get, invalidate, target]);

  return <OrbitControls makeDefault target={target} enableZoom={!justLooking} enablePan={!justLooking} enableDamping dampingFactor={0.16} minDistance={60} maxDistance={2400} maxPolarAngle={Math.PI * 0.46} />;
}
