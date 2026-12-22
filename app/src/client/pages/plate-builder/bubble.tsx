import { Html } from "@react-three/drei";
import { motion } from "motion/react";
import { useRef } from "react";
import { Vector3, type Camera, type Object3D } from "three";

import { PixelIcon, type IconName } from "@client/ui/pixel/icons";
import type { Bounds } from "@shared/geometry/types";

export type Tool = "flat" | "turn" | "paint";

const ACTIONS: Array<{ tool: Tool; label: string; icon: IconName }> = [
  { tool: "flat", label: "Lay flat", icon: "down" },
  { tool: "turn", label: "Turn", icon: "refresh" },
  { tool: "paint", label: "Paint supports", icon: "pencil" },
];

const ACTION = "flex h-9 items-center gap-2 px-2.5 text-[0.86rem] font-semibold leading-none text-text hover:bg-text/[0.06] active:bg-text/[0.1]";

/** What you can do to the object you clicked, in a small box over its head. */
export function Bubble({ over, onTool, onRemove }: { over: Bounds; onTool: (tool: Tool) => void; onRemove: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  // Stay inside the drawing, however close to the edge the model is.
  const calculatePosition = (object: Object3D, camera: Camera, size: { width: number; height: number }) => {
    const p = new Vector3().setFromMatrixPosition(object.matrixWorld).project(camera);
    const half = (box.current?.offsetWidth ?? 300) / 2 + 8;
    const tall = (box.current?.offsetHeight ?? 50) + 8;
    const x = (p.x * size.width) / 2 + size.width / 2;
    const y = (-p.y * size.height) / 2 + size.height / 2 - 16;
    return [Math.max(half, Math.min(size.width - half, x)), Math.max(tall, Math.min(size.height - 8, y))];
  };
  return (
    <Html position={[over.center[0], over.center[1], over.max[2]]} calculatePosition={calculatePosition} zIndexRange={[20, 10]}>
      <div ref={box} className="w-max -translate-x-1/2 -translate-y-full" onPointerDown={(e) => e.stopPropagation()}>
        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 520, damping: 28 }} style={{ transformOrigin: "50% 100%" }}>
          <div role="toolbar" aria-label="This object" className="px px-card flex items-center gap-0.5 p-1 [--px-c:var(--color-text)] [--px-dc:var(--color-text)]">
            {ACTIONS.map(({ tool, label, icon }) => (
              <button key={tool} type="button" onClick={() => onTool(tool)} className={ACTION}>
                <PixelIcon name={icon} size={18} />
                {label}
              </button>
            ))}
            <span aria-hidden className="mx-0.5 h-6 w-px bg-rule" />
            <button type="button" onClick={onRemove} className={`${ACTION} text-back-deep hover:bg-back-wash`} title="Remove (Delete)">
              <PixelIcon name="trash" size={18} />
              Remove
            </button>
          </div>
        </motion.div>
      </div>
    </Html>
  );
}
