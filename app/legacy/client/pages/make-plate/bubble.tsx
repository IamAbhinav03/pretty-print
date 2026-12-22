import { Html } from "@react-three/drei";
import { motion } from "motion/react";
import { useRef } from "react";
import { Vector3, type Camera, type Object3D } from "three";

import { Doodle, type DoodleName } from "@client/components/doodles";
import { Sheet } from "@client/components/sheet";
import type { Bounds } from "@shared/geometry/types";

export type Tool = "flat" | "turn" | "paint";

const ACTIONS: Array<{ tool: Tool; label: string; icon: DoodleName }> = [
  { tool: "flat", label: "Lay flat", icon: "flat" },
  { tool: "turn", label: "Turn", icon: "turn" },
  { tool: "paint", label: "Paint supports", icon: "brush" },
];

/** What you can do to the model you clicked, in a bubble over its head. */
export function Bubble({ over, onTool }: { over: Bounds; onTool: (tool: Tool) => void }) {
  const box = useRef<HTMLDivElement>(null);
  // Stay inside the drawing, however close to the edge the model is.
  const calculatePosition = (object: Object3D, camera: Camera, size: { width: number; height: number }) => {
    const p = new Vector3().setFromMatrixPosition(object.matrixWorld).project(camera);
    const half = (box.current?.offsetWidth ?? 300) / 2 + 8;
    const tall = (box.current?.offsetHeight ?? 60) + 8;
    const x = (p.x * size.width) / 2 + size.width / 2;
    const y = (-p.y * size.height) / 2 + size.height / 2 - 16;
    return [Math.max(half, Math.min(size.width - half, x)), Math.max(tall, Math.min(size.height - 8, y))];
  };
  return (
    <Html position={[over.center[0], over.center[1], over.max[2]]} calculatePosition={calculatePosition} zIndexRange={[20, 10]}>
      <div ref={box} className="w-max -translate-x-1/2 -translate-y-full" onPointerDown={(e) => e.stopPropagation()}>
        <motion.div initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 520, damping: 24 }} style={{ transformOrigin: "50% 100%" }}>
          <Sheet radius={9} shadow={3} className="flex gap-0.5 p-1.5">
            {ACTIONS.map(({ tool, label, icon }) => (
              <button key={tool} type="button" onClick={() => onTool(tool)} className="swipe flex min-h-[44px] items-center gap-2 border-0 bg-transparent px-2.5 font-semibold leading-none sm:px-3">
                <Doodle name={icon} size={20} />
                {label}
              </button>
            ))}
            <svg aria-hidden viewBox="0 0 26 18" width={26} height={18} className="absolute -bottom-[15px] left-1/2 -translate-x-1/2 overflow-visible">
              <path d="M3 2Q8 9 12 16Q17 9 23 2" fill="#fff" stroke="var(--color-ink)" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
              <path d="M5 0H21" stroke="#fff" strokeWidth={5} />
            </svg>
          </Sheet>
        </motion.div>
      </div>
    </Html>
  );
}
