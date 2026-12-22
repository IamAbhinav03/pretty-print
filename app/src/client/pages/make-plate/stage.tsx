import { useThree } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { BufferAttribute, BufferGeometry, Vector3, type Group, type Mesh } from "three";

import { BedCanvas } from "@client/components/bed-canvas";
import { Button } from "@client/components/button";
import { Dropdown } from "@client/components/dropdown";
import { Sketch } from "@client/components/sketch";
import { regionAt, type FlatRegion } from "@shared/geometry/coplanar";
import { PAINT_BLOCK, PAINT_ENFORCE, brushValue, maskToPaint, paintSphere, paintToMask, paintedPositions, type PaintBrush, type SupportPaint } from "@shared/geometry/paint";
import { layFlatRotation, placeModel } from "@shared/geometry/placement";
import type { PrinterBed } from "@shared/geometry/printers";
import type { Quat, Vec2 } from "@shared/geometry/types";

import { Bubble, type Tool } from "./bubble";
import { keepOnBed, troubles, type Placed, type Trouble } from "./layout";
import { Rings } from "./rings";
import { Thing, type Hit } from "./thing";

const SIZES = { small: 1.5, medium: 4, big: 10 };
type BrushSize = keyof typeof SIZES;

type Props = {
  bed: PrinterBed;
  placed: Placed[];
  trouble: Map<string, Trouble>;
  /** What to do about it. */
  advice: string | null;
  colour: string;
  titleOf: (jobId: number) => string;
  picked: string | null;
  onPick: (id: string | null) => void;
  tool: Tool | null;
  onTool: (tool: Tool | null) => void;
  /** `nudged`: with the arrow keys, a step at a time. */
  onMove: (id: string, at: Vec2, nudged?: boolean) => void;
  onTurn: (jobId: number, rotation: Quat) => void;
  onPaint: (jobId: number, paint: SupportPaint) => void;
  onRemove: (id: string) => void;
};

/** The bed with everything on it. Hold a model and drag it; click one for more. */
export function Stage({ bed, placed, trouble, advice, colour, titleOf, picked, onPick, tool, onTool, onMove, onTurn, onPaint, onRemove }: Props) {
  const chosen = placed.find((p) => p.copy.id === picked) ?? null;
  const [held, setHeld] = useState(false);
  const [angle, setAngle] = useState<number | null>(null);
  const [brush, setBrush] = useState<PaintBrush>("enforce");
  const [brushSize, setBrushSize] = useState<BrushSize>("medium");

  // While a model is in hand, what it bumps into right now.
  const [bumps, setBumps] = useState<Map<string, Trouble> | null>(null);
  const drag = (item: Placed) => (wanted: Vec2) => {
    const at = keepOnBed(wanted, item.transform.world.size, bed);
    const moved = placed.map((p) => (p === item ? { ...p, transform: placeModel(p.model, { rotation: p.pose.rotation, position: at }) } : p));
    const now = troubles(moved, bed);
    setHeld(true);
    setBumps((before) => (before && same(before, now) ? before : now));
    return at;
  };
  const drop = (item: Placed) => (at: Vec2 | null) => {
    setHeld(false);
    setBumps(null);
    if (at) onMove(item.copy.id, at);
  };
  const wrong = bumps ?? trouble;

  const pivot = useRef<Group>(null);
  const turning = useRef(false);

  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    const step = event.shiftKey ? 10 : 1;
    const nudge: Record<string, Vec2> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    const by = nudge[event.key];
    if (by && chosen) {
      const [x, y] = chosen.copy.at!;
      onMove(chosen.copy.id, keepOnBed([x + by[0], y + by[1]], chosen.transform.world.size, bed), true);
    } else if ((event.key === "Enter" || event.key === " ") && placed.length) {
      onPick(placed[(placed.findIndex((p) => p.copy.id === picked) + 1) % placed.length]!.copy.id);
    } else if ((event.key === "Delete" || event.key === "Backspace") && chosen) {
      onRemove(chosen.copy.id);
    } else if (event.key === "Escape") {
      if (tool) onTool(null);
      else onPick(null);
    } else return;
    event.preventDefault();
  };

  const roomOnRight = Math.max(0, ...placed.map((p) => Math.ceil(p.transform.world.max[0] - bed.width)));
  const jobs = [...new Set(placed.map((p) => p.copy.jobId))];

  return (
    <div
      tabIndex={0}
      role="application"
      aria-label="The printer bed. Press Enter to pick a print, arrow keys to slide it, Delete to take it off."
      onKeyDown={keys}
      className="relative size-full"
    >
      <BedCanvas bed={bed} roomOnRight={roomOnRight} onEmptyClick={() => !tool && onPick(null)}>
        {jobs.map((jobId) => (
          <JobCopies
            key={jobId}
            copies={placed.filter((p) => p.copy.jobId === jobId)}
            colour={colour}
            picked={picked}
            wrong={wrong}
            tool={tool}
            brush={brush}
            radius={SIZES[brushSize]}
            pivot={pivot}
            turning={turning}
            onPick={onPick}
            drag={drag}
            drop={drop}
            onFlat={(rotation) => {
              onTurn(jobId, rotation);
              onTool(null);
            }}
            onPaint={(paint) => onPaint(jobId, paint)}
          />
        ))}
        {chosen && tool === "turn" && <Rings key={chosen.copy.id} placed={chosen} pivot={pivot} turning={turning} onAngle={setAngle} onTurned={(rotation) => onTurn(chosen.copy.jobId, rotation)} />}
        {chosen && !tool && !held && <Bubble key={chosen.copy.id} over={chosen.transform.world} onTool={onTool} />}
      </BedCanvas>

      {tool && (
        <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex justify-center">
          <Sketch radius={10} shadow={4} className="pop-in pointer-events-auto flex flex-wrap items-center justify-center gap-x-3 gap-y-2 px-4 py-2.5">
            {tool === "flat" && <p className="font-bold">Click the side that should face down</p>}
            {tool === "turn" && <p className="min-w-[11rem] font-bold tabular-nums">{angle === null ? "Pull a ring to turn it" : `${angle}°`}</p>}
            {tool === "paint" && (
              <>
                <div className="w-[15.5rem]">
                  <Dropdown
                    label="Brush"
                    hideLabel
                    value={brush}
                    onChange={setBrush}
                    options={[
                      { value: "enforce", label: "Add supports", picture: <Dab colour={MARKS.enforce} /> },
                      { value: "block", label: "Keep supports off", picture: <Dab colour={MARKS.block} /> },
                      { value: "erase", label: "Rub out", picture: <Dab colour="#fff" /> },
                    ]}
                  />
                </div>
                <div className="w-[12rem]">
                  <Dropdown
                    label="Brush size"
                    hideLabel
                    value={brushSize}
                    onChange={setBrushSize}
                    options={[
                      { value: "small", label: "Small", picture: <Dab colour="#17142e" size={9} /> },
                      { value: "medium", label: "Medium", picture: <Dab colour="#17142e" size={15} /> },
                      { value: "big", label: "Big", picture: <Dab colour="#17142e" size={22} /> },
                    ]}
                  />
                </div>
              </>
            )}
            <Button onClick={() => onTool(null)}>{tool === "flat" ? "Never mind" : "Done"}</Button>
          </Sketch>
        </div>
      )}

      {advice && !held && (
        <div className="pointer-events-none absolute inset-x-3 bottom-4 z-20 hidden justify-center lg:flex">
          <Sketch radius={9} shadow={4} className="pop-in px-5 py-2.5">
            <p role="status" className="font-bold text-oops">
              {advice}
            </p>
          </Sketch>
        </div>
      )}

      <p aria-live="polite" className="sr-only">
        {chosen && `${titleOf(chosen.copy.jobId)}, ${Math.round(chosen.copy.at![0])} millimetres from the left and ${Math.round(chosen.copy.at![1])} from the front.${trouble.has(chosen.copy.id) ? " It does not fit there." : ""}`}
      </p>
    </div>
  );
}

const same = (a: Map<string, Trouble>, b: Map<string, Trouble>) => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);

const Dab = ({ colour, size = 22 }: { colour: string; size?: number }) => (
  <span className="grid size-[24px] flex-none place-items-center">
    <span className="rounded-full border-[2.5px] border-ink" style={{ width: size, height: size, background: colour }} />
  </span>
);

/** What painted supports look like on a model. */
const MARKS = { enforce: "#00c2a0", block: "#ff3d7f", under: "#ffd23f" };

/** All copies of one job. They share a shape, a pose and their paint. */
function JobCopies({
  copies,
  colour,
  picked,
  wrong,
  tool,
  brush,
  radius,
  pivot,
  turning,
  onPick,
  drag,
  drop,
  onFlat,
  onPaint,
}: {
  copies: Placed[];
  colour: string;
  picked: string | null;
  wrong: Map<string, Trouble>;
  tool: Tool | null;
  brush: PaintBrush;
  radius: number;
  pivot: React.RefObject<Group | null>;
  turning: React.RefObject<boolean>;
  onPick: (id: string) => void;
  drag: (item: Placed) => (at: Vec2) => Vec2;
  drop: (item: Placed) => (at: Vec2 | null) => void;
  onFlat: (rotation: Quat) => void;
  onPaint: (paint: SupportPaint) => void;
}) {
  const get = useThree((s) => s.get);
  const invalidate = useThree((s) => s.invalidate);
  const { model, pose } = copies[0]!;
  const { geometry, triangleCount } = model;

  /* ----- lay flat: the side under the pointer lights up ----- */

  const [side, setSide] = useState<{ id: string; region: FlatRegion } | null>(null);
  useEffect(() => {
    if (tool !== "flat") setSide(null);
  }, [tool]);
  const sideShape = useTriangles(
    useMemo(() => {
      if (!side) return null;
      const from = geometry.getAttribute("position").array;
      const out = new Float32Array(side.region.triangles.length * 9);
      side.region.triangles.forEach((t, i) => {
        for (let k = 0; k < 9; k += 1) out[i * 9 + k] = from[t * 9 + k]!;
      });
      return out;
    }, [side, geometry]),
  );

  /* ----- painting supports ----- */

  const mask = useMemo(() => paintToMask(pose.paint, triangleCount), [pose.paint, triangleCount]);
  const [strokes, setStrokes] = useState(0);
  // `strokes` says the mask changed in place.
  const enforced = useTriangles(useMemo(() => paintedPositions(geometry, mask, PAINT_ENFORCE), [geometry, mask, strokes])); // eslint-disable-line react-hooks/exhaustive-deps
  const blocked = useTriangles(useMemo(() => paintedPositions(geometry, mask, PAINT_BLOCK), [geometry, mask, strokes])); // eslint-disable-line react-hooks/exhaustive-deps

  const painting = useRef(false);
  const tip = useRef<Mesh>(null);
  const finish = useCallback(() => {
    if (!painting.current) return;
    painting.current = false;
    const controls = get().controls as { enabled: boolean } | null;
    if (controls) controls.enabled = true;
    onPaint(maskToPaint(mask));
  }, [get, mask, onPaint]);
  useEffect(() => {
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    return () => {
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
    };
  }, [finish]);

  const paintAt = ({ event, body, triangle }: Hit) => {
    const at = body.worldToLocal(event.point.clone());
    const eye = body.worldToLocal(get().camera.position.clone());
    if (paintSphere(geometry, mask, brushValue(brush), triangle, at.toArray(), radius, eye.toArray())) setStrokes((n) => n + 1);
  };

  const showTip = ({ event, body }: Hit) => {
    if (!tip.current || !event.face) return;
    const out = event.face.normal.clone().transformDirection(body.matrixWorld);
    tip.current.visible = true;
    tip.current.position.copy(event.point).addScaledVector(out, 0.15);
    tip.current.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), out);
    invalidate();
  };

  const onHit = (item: Placed) => (kind: "down" | "move" | "out" | "click", hit: Hit) => {
    if (tool === "flat") {
      const region = kind === "out" ? undefined : regionAt(geometry, hit.triangle);
      if (kind === "click" && region) onFlat(layFlatRotation(region.normal, item.pose.rotation));
      else if (region !== side?.region) setSide(region ? { id: item.copy.id, region } : null);
    }
    if (tool === "paint") {
      if (kind === "out") {
        if (tip.current) tip.current.visible = false;
        invalidate();
        return;
      }
      showTip(hit);
      if (kind === "down" && hit.event.button === 0) {
        painting.current = true;
        (get().controls as { enabled: boolean } | null)!.enabled = false;
      }
      if (kind !== "click" && painting.current) paintAt(hit);
    }
  };

  const paint = [
    ...(enforced ? [{ geometry: enforced, colour: MARKS.enforce }] : []),
    ...(blocked ? [{ geometry: blocked, colour: MARKS.block }] : []),
  ];

  return (
    <>
      {copies.map((item) => {
        const { id } = item.copy;
        const isPicked = id === picked;
        return (
          <Thing
            key={id}
            placed={item}
            colour={colour}
            look={wrong.has(id) ? "wrong" : isPicked ? "picked" : "plain"}
            mode={tool ? "tool" : "drag"}
            onPick={() => onPick(id)}
            onDrag={drag(item)}
            onDrop={drop(item)}
            onHit={onHit(item)}
            overlays={side?.id === id && sideShape ? [...paint, { geometry: sideShape, colour: MARKS.under }] : paint}
            pivotRef={isPicked ? pivot : undefined}
            turning={isPicked ? turning : undefined}
          />
        );
      })}
      {tool === "paint" && (
        <mesh ref={tip} visible={false} raycast={() => null} renderOrder={5}>
          <ringGeometry args={[radius * 0.9, radius, 40]} />
          <meshBasicMaterial color="#17142e" depthTest={false} transparent side={2} toneMapped={false} />
        </mesh>
      )}
    </>
  );
}

/** Loose triangles as a shape to draw, freed when they change. */
function useTriangles(positions: Float32Array | null): BufferGeometry | null {
  const shape = useMemo(() => {
    if (!positions?.length) return null;
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(positions, 3));
    return g;
  }, [positions]);
  useEffect(() => () => shape?.dispose(), [shape]);
  return shape;
}
