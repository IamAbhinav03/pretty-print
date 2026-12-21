"use client";

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from "react";
import { Canvas, useThree, type ThreeEvent } from "@react-three/fiber";
import { OrbitControls, TransformControls } from "@react-three/drei";
import { BufferAttribute, BufferGeometry, DoubleSide, Vector3, type Group, type Mesh } from "three";
import { Spinner } from "@/components/ui";
import { autoArrange, boundsProblem, type BoundsProblem } from "@/lib/geometry/arrange";
import { ensureBvh, fastRaycast } from "@/lib/geometry/bvh";
import { SCENE_UP } from "@/lib/geometry/coords";
import { regionAt, type FlatRegion } from "@/lib/geometry/coplanar";
import { brushValue, PAINT_BLOCK, PAINT_ENFORCE, paintedPositions, paintSphere, type PaintBrush } from "@/lib/geometry/paint";
import {
  layFlatRotation,
  matrixOf,
  placeModel,
  quatFrom,
  rotatedBoundsCached,
  sameRotation,
  type PlacedTransform,
} from "@/lib/geometry/placement";
import { DEFAULT_PRINTER, PRINTER_BEDS, type PlateRect, type PrinterBed } from "@/lib/geometry/printers";
import type { Bounds, LoadedModel, Quat, Vec2, Vec3 } from "@/lib/geometry/types";
import type { PlateTool } from "./orient-panel";
import type { LayoutEntry, PlateStore } from "./plate-store";
import type { PlateChange, PlateModel, PlateViewerCanvasProps } from "./plate-viewer";
import { BuildPlate, Footprint, FOV, Framing, Lights, ModelMesh } from "./scene";
import { readTokens, type ViewerTokens } from "./tokens";
import { useModels } from "./use-model";

const noRaycast = () => null;
const SNAP = Math.PI / 12;
const HINT: Record<PlateTool, string> = {
  select: "click a model to pick it · drag to orbit",
  move: "drag the arrows to slide it · drag elsewhere to orbit",
  rotate: "drag a ring to turn it · hold shift for 15° steps",
  "lay-flat": "click a face to put it on the plate",
  paint: "drag on a model to paint · drag off it to orbit",
};
const PROBLEM: Record<Exclude<BoundsProblem, null>, string> = {
  "off-plate": "off the plate",
  "too-tall": "too tall",
  excluded: "in a no-go zone",
};

/** A mesh of some triangles of a model, for the lay-flat highlight and the paint layers. */
function Overlay({ positions, colour, opacity = 1 }: { positions: Float32Array; colour: string; opacity?: number }) {
  const geometry = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(positions, 3));
    return g;
  }, [positions]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  if (positions.length === 0) return null;
  return (
    <mesh geometry={geometry} raycast={noRaycast} renderOrder={2}>
      <meshBasicMaterial
        color={colour}
        side={DoubleSide}
        transparent={opacity < 1}
        opacity={opacity}
        polygonOffset
        polygonOffsetFactor={-2}
        polygonOffsetUnits={-2}
        toneMapped={false}
      />
    </mesh>
  );
}

function regionPositions(model: LoadedModel, region: FlatRegion): Float32Array {
  const p = model.geometry.getAttribute("position").array;
  const out = new Float32Array(region.triangles.length * 9);
  region.triangles.forEach((t, i) => {
    for (let k = 0; k < 9; k += 1) out[i * 9 + k] = p[t * 9 + k];
  });
  return out;
}

type ItemProps = {
  item: PlateModel;
  model: LoadedModel;
  placed: PlacedTransform;
  problem: BoundsProblem;
  selected: boolean;
  tool: PlateTool;
  brush: PaintBrush;
  brushRadius: number;
  tokens: ViewerTokens;
  commitTick: number;
  store: PlateStore;
  storeVersion: number;
  ringRef: RefObject<Mesh | null>;
  onPivot: (group: Group | null) => void;
  onSelect: (id: string | null) => void;
  onLayFlat: (id: string, normal: Vec3) => void;
  onPaintChange?: (id: string, paint: { enforce: number[]; block: number[] }) => void;
};

function PlateItem({
  item,
  model,
  placed,
  problem,
  selected,
  tool,
  brush,
  brushRadius,
  tokens,
  commitTick,
  store,
  storeVersion,
  ringRef,
  onPivot,
  onSelect,
  onLayFlat,
  onPaintChange,
}: ItemProps) {
  const get = useThree((state) => state.get);
  const invalidate = useThree((state) => state.invalidate);
  const pivot = useRef<Group | null>(null);
  const setPivot = useCallback(
    (group: Group | null) => {
      pivot.current = group;
      if (selected) onPivot(group);
    },
    [selected, onPivot],
  );

  // Placement goes on imperatively, and again after every gizmo release, so a
  // parent that ignores onChange snaps the model back instead of leaving it adrift.
  const [tx, ty, tz] = placed.translation;
  const [qx, qy, qz, qw] = placed.rotation;
  useLayoutEffect(() => {
    const group = pivot.current;
    if (!group) return;
    group.position.set(tx, ty, tz);
    group.quaternion.set(qx, qy, qz, qw);
    group.updateMatrixWorld();
    invalidate();
  }, [tx, ty, tz, qx, qy, qz, qw, commitTick, invalidate]);

  // Hover and paint need fast picking.
  const picking = tool === "lay-flat" || tool === "paint";
  useEffect(() => {
    if (picking) ensureBvh(model.geometry);
  }, [picking, model.geometry]);

  // Lay-flat hover.
  const [hover, setHover] = useState<FlatRegion | null>(null);
  const hoverPositions = useMemo(() => (hover && tool === "lay-flat" ? regionPositions(model, hover) : null), [hover, tool, model]);

  // Support paint.
  const mask = useMemo(
    () => store.maskFor(item.id, model.geometry, model.triangleCount, item.paint),
    [store, item.id, model, item.paint],
  );
  const [paintTick, setPaintTick] = useState(0);
  const enforce = useMemo(
    () => paintedPositions(model.geometry, mask, PAINT_ENFORCE),
    // paintTick and storeVersion say the mask changed in place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [model.geometry, mask, paintTick, storeVersion],
  );
  const block = useMemo(
    () => paintedPositions(model.geometry, mask, PAINT_BLOCK),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [model.geometry, mask, paintTick, storeVersion],
  );
  const stroke = useRef(false);

  const paintAt = (event: ThreeEvent<PointerEvent>) => {
    const mesh = event.object as Mesh;
    const hit = mesh.worldToLocal(event.point.clone());
    const eye = mesh.worldToLocal(get().camera.position.clone());
    const changed = paintSphere(
      model.geometry,
      mask,
      brushValue(brush),
      event.faceIndex ?? -1,
      [hit.x, hit.y, hit.z],
      brushRadius,
      [eye.x, eye.y, eye.z],
    );
    if (changed) setPaintTick((n) => n + 1);
  };

  const moveRing = (event: ThreeEvent<PointerEvent>) => {
    const ringMesh = ringRef.current;
    if (!ringMesh || !event.face) return;
    const normal = event.face.normal.clone().transformDirection(event.object.matrixWorld);
    ringMesh.visible = true;
    ringMesh.position.copy(event.point).addScaledVector(normal, 0.08);
    ringMesh.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), normal);
    ringMesh.scale.setScalar(brushRadius);
    invalidate();
  };

  const endStroke = useEffectEvent(() => {
    if (!stroke.current) return;
    stroke.current = false;
    const controls = get().controls as unknown as { enabled: boolean } | null;
    if (controls) controls.enabled = true;
    const paint = store.commit(item.id);
    if (paint) onPaintChange?.(item.id, paint);
  });
  useEffect(() => {
    const up = () => endStroke();
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, []);

  const look = problem ? "warning" : selected ? "selected" : "plain";

  return (
    <group ref={setPivot}>
      <ModelMesh
        geometry={model.geometry}
        triangles={model.triangleCount}
        colour={item.colour}
        tokens={tokens}
        look={look}
        position={placed.meshOffset}
        raycast={fastRaycast}
        onClick={(event) => {
          if (event.delta > 4 || tool === "paint") return;
          event.stopPropagation();
          if (tool === "lay-flat") {
            const region = event.faceIndex != null ? regionAt(model.geometry, event.faceIndex) : undefined;
            if (region) onLayFlat(item.id, region.normal);
            setHover(null);
            return;
          }
          onSelect(item.id);
        }}
        onPointerDown={(event) => {
          if (tool !== "paint" || event.button !== 0) return;
          event.stopPropagation();
          const controls = get().controls as unknown as { enabled: boolean } | null;
          if (controls) controls.enabled = false;
          stroke.current = true;
          if (!selected) onSelect(item.id);
          paintAt(event);
        }}
        onPointerMove={
          picking
            ? (event) => {
                event.stopPropagation();
                if (tool === "lay-flat") {
                  const region = event.faceIndex != null ? regionAt(model.geometry, event.faceIndex) : undefined;
                  if (region !== hover) setHover(region ?? null);
                } else {
                  moveRing(event);
                  if (stroke.current) paintAt(event);
                }
              }
            : undefined
        }
        onPointerOut={
          picking
            ? () => {
                setHover(null);
                if (ringRef.current) {
                  ringRef.current.visible = false;
                  invalidate();
                }
              }
            : undefined
        }
      />
      <group position={placed.meshOffset}>
        {hoverPositions && <Overlay positions={hoverPositions} colour={tokens.sun} opacity={0.9} />}
        <Overlay positions={enforce} colour={tokens.mint} />
        <Overlay positions={block} colour={tokens.cherry} />
      </group>
    </group>
  );
}

type Laid = { item: PlateModel; model: LoadedModel; placed: PlacedTransform; problem: BoundsProblem };

function PlateScene({
  bed,
  laid,
  tokens,
  tool,
  brush,
  brushRadius,
  selectedId,
  store,
  gizmoUntilRef,
  onSelect,
  onCommit,
  onPaintChange,
}: {
  bed: PrinterBed;
  laid: Laid[];
  tokens: ViewerTokens;
  tool: PlateTool;
  brush: PaintBrush;
  brushRadius: number;
  selectedId: string | null;
  store: PlateStore;
  gizmoUntilRef: RefObject<number>;
  onSelect: (id: string | null) => void;
  onCommit: (id: string, rotation: Quat, position: Vec2) => void;
  onPaintChange?: (id: string, paint: { enforce: number[]; block: number[] }) => void;
}) {
  const storeVersion = useSyncExternalStore(store.subscribe, store.getVersion, store.getVersion);
  const [pivot, setPivot] = useState<Group | null>(null);
  const [commitTick, setCommitTick] = useState(0);
  const [shift, setShift] = useState(false);
  const ringRef = useRef<Mesh | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => setShift(event.shiftKey);
    const onBlur = () => setShift(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  const selected = laid.find((entry) => entry.item.id === selectedId) ?? null;
  const gizmo = selected && pivot && (tool === "move" || tool === "rotate") ? tool : null;

  const release = () => {
    gizmoUntilRef.current = performance.now() + 300;
    if (!selected || !pivot) return;
    const { item, model, placed } = selected;
    let rotation = placed.rotation;
    let rotated: Bounds = placed.rotated;
    if (gizmo === "rotate") {
      rotation = quatFrom(pivot.quaternion);
      rotated = rotatedBoundsCached(model, rotation);
    }
    const position: Vec2 = [pivot.position.x + rotated.center[0], pivot.position.y + rotated.center[1]];
    const before = item.position ?? [placed.world.center[0], placed.world.center[1]];
    const moved = Math.hypot(position[0] - before[0], position[1] - before[1]) > 0.001;
    if (moved || !sameRotation(rotation, placed.rotation)) onCommit(item.id, rotation, position);
    setCommitTick((n) => n + 1);
  };

  const onLayFlat = (id: string, normal: Vec3) => {
    const entry = laid.find((e) => e.item.id === id);
    if (!entry) return;
    onSelect(id);
    onCommit(id, layFlatRotation(normal, entry.placed.rotation), [entry.placed.world.center[0], entry.placed.world.center[1]]);
  };

  const radius = Math.max(bed.width, bed.depth) * 0.42;
  const target = useMemo<Vec3>(() => [bed.width / 2, bed.depth / 2, 0], [bed.width, bed.depth]);

  return (
    <>
      <Lights />
      <BuildPlate bed={bed} tokens={tokens} />
      {laid.map(({ item, model, placed, problem }) => (
        <PlateItem
          key={item.id}
          item={item}
          model={model}
          placed={placed}
          problem={problem}
          selected={item.id === selectedId}
          tool={tool}
          brush={brush}
          brushRadius={brushRadius}
          tokens={tokens}
          commitTick={commitTick}
          store={store}
          storeVersion={storeVersion}
          ringRef={ringRef}
          onPivot={setPivot}
          onSelect={onSelect}
          onLayFlat={onLayFlat}
          onPaintChange={onPaintChange}
        />
      ))}
      {laid.map(({ item, placed, problem }) =>
        problem || item.id === selectedId ? (
          <Footprint key={`fp-${item.id}`} bounds={placed.world} colour={problem ? tokens.cherryDk : tokens.aquaDk} />
        ) : null,
      )}
      {tool === "paint" && (
        <mesh ref={ringRef} visible={false} raycast={noRaycast} renderOrder={3}>
          <ringGeometry args={[0.86, 1, 48]} />
          <meshBasicMaterial
            color={brush === "block" ? tokens.cherryDk : brush === "erase" ? tokens.ink : tokens.mint}
            side={DoubleSide}
            transparent
            opacity={0.9}
            depthTest={false}
            toneMapped={false}
          />
        </mesh>
      )}
      {gizmo && pivot && (
        <TransformControls
          object={pivot}
          mode={gizmo === "move" ? "translate" : "rotate"}
          space="world"
          showZ={gizmo === "rotate"}
          rotationSnap={shift ? SNAP : null}
          translationSnap={shift ? 5 : null}
          size={1.15}
          onMouseUp={release}
        />
      )}
      <Framing target={target} radius={radius} direction={PLATE_VIEW} />
      <OrbitControls
        makeDefault
        target={target}
        enableDamping
        dampingFactor={0.14}
        minDistance={30}
        maxDistance={radius * 8}
        maxPolarAngle={Math.PI * 0.55}
      />
    </>
  );
}

/** Auto-arranged positions from a JSON key ({ free: [id, w, d][], taken: rect[] }); stable while the key is. */
function useArranged(key: string, bed: PrinterBed): Record<string, Vec2> {
  return useMemo(() => {
    if (!key) return {};
    const { free, taken } = JSON.parse(key) as { free: [string, number, number][]; taken: PlateRect[] };
    if (!free.length) return {};
    return autoArrange(
      free.map(([id, w, d]) => ({ id, size: [w, d] as Vec2 })),
      bed,
      undefined,
      taken,
    ).positions;
  }, [key, bed]);
}

/** From the front, a little to the right, well above. */
const PLATE_VIEW: Vec3 = [0.18, -1, 1.05];

export default function PlateViewerCanvas({
  printer,
  models,
  selectedId,
  onSelect,
  onChange,
  tool,
  brush = "enforce",
  brushRadius = 3,
  onPaintChange,
  onArrange,
  store,
}: PlateViewerCanvasProps) {
  const bed = PRINTER_BEDS[printer] ?? PRINTER_BEDS[DEFAULT_PRINTER];
  const tokens = useMemo(() => readTokens(), []);
  const states = useModels(models.map((m) => ({ url: m.url, format: m.format })));
  const gizmoUntilRef = useRef(0);

  const ready = models.flatMap((item) => {
    const state = states[`${item.format}:${item.url}`];
    return state?.status === "ready" ? [{ item, model: state.model, rotated: rotatedBoundsCached(state.model, item.rotation) }] : [];
  });
  const loading = models.filter((item) => states[`${item.format}:${item.url}`]?.status === "loading").length;
  const failed = models.filter((item) => states[`${item.format}:${item.url}`]?.status === "error");

  // Auto-arrange the ones without a position once every model has settled, around the ones that have
  // one. Keyed on the footprints so it reruns only when they change.
  const settled = loading === 0;
  const fixed = ready.filter((r) => r.item.position);
  const arrangeKey = settled
    ? JSON.stringify({
        free: ready.filter((r) => !r.item.position).map((r) => [r.item.id, +r.rotated.size[0].toFixed(2), +r.rotated.size[1].toFixed(2)]),
        taken: fixed.map((r) => {
          const [x, y] = r.item.position as Vec2;
          const [w, d] = r.rotated.size;
          return [+(x - w / 2).toFixed(2), +(y - d / 2).toFixed(2), +(x + w / 2).toFixed(2), +(y + d / 2).toFixed(2)];
        }),
      })
    : "";
  const arranged = useArranged(arrangeKey, bed);

  const laid: Laid[] = ready.flatMap(({ item, model, rotated }) => {
    const position = item.position ?? arranged[item.id];
    // Unplaced models wait for the arrangement rather than jump.
    if (!position) return [];
    const placed = placeModel(model, { rotation: item.rotation, position }, rotated);
    return [{ item, model, placed, problem: boundsProblem(placed.world, bed) }];
  });

  // Keep the handle's view of the layout current.
  useEffect(() => {
    const entries = new Map<string, LayoutEntry>();
    for (const { item, placed, problem } of laid) {
      entries.set(item.id, {
        placed,
        rotation: placed.rotation,
        position: [placed.world.center[0], placed.world.center[1]],
        problem,
      });
    }
    store.setLayout(entries);
  });

  const announceArrange = useEffectEvent((positions: Record<string, Vec2>) => onArrange?.(positions));
  useEffect(() => {
    if (Object.keys(arranged).length) announceArrange(arranged);
  }, [arranged]);

  const commit = (id: string, rotation: Quat, position: Vec2) => {
    const entry = laid.find((e) => e.item.id === id);
    if (!entry) return;
    const placed = placeModel(entry.model, { rotation, position });
    const change: PlateChange = { rotation, position, matrix: matrixOf(placed) };
    onChange(id, change);
  };

  const problems = laid.filter((entry) => entry.problem);
  const selected = laid.find((entry) => entry.item.id === selectedId);
  const picking = tool === "lay-flat" || tool === "paint";

  return (
    <>
      <div
        role="application"
        aria-roledescription="build plate"
        aria-label={`${bed.name} plate with ${models.length} model${models.length === 1 ? "" : "s"}${
          selected ? `, ${selected.item.label} selected` : ""
        }. ${HINT[tool]}.`}
        className={`absolute inset-0 ${picking ? "cursor-crosshair" : ""}`}
      >
        <Canvas
          flat
          dpr={[1, 2]}
          frameloop="demand"
          camera={{ up: SCENE_UP, fov: FOV, near: 1, far: 10000, position: [bed.width / 2, -bed.depth, bed.depth] }}
          style={{ touchAction: "none" }}
          onPointerMissed={() => {
            if (performance.now() < gizmoUntilRef.current) return;
            onSelect(null);
          }}
        >
          <PlateScene
            bed={bed}
            laid={laid}
            tokens={tokens}
            tool={tool}
            brush={brush}
            brushRadius={brushRadius}
            selectedId={selectedId}
            store={store}
            gizmoUntilRef={gizmoUntilRef}
            onSelect={onSelect}
            onCommit={commit}
            onPaintChange={onPaintChange}
          />
        </Canvas>
      </div>

      <div className="pointer-events-none absolute left-[12px] top-[12px] flex max-w-[calc(100%-24px)] flex-wrap items-center gap-[8px]">
        {selected && (
          <span className="rounded-chip border-[2px] border-ink bg-aqua-wash px-[10px] py-[5px] font-mono text-[11.5px] font-bold uppercase tracking-[0.06em] text-ink">
            {selected.item.label}
          </span>
        )}
        {problems.map(({ item, problem }) => (
          <span
            key={item.id}
            className="rounded-chip border-[2px] border-ink bg-cherry-dk px-[10px] py-[5px] font-mono text-[11.5px] font-bold uppercase tracking-[0.06em] text-cream"
          >
            {item.label} · {PROBLEM[problem as Exclude<BoundsProblem, null>]}
          </span>
        ))}
        {failed.map((item) => (
          <span
            key={item.id}
            className="rounded-chip border-[2px] border-ink bg-cherry-wash px-[10px] py-[5px] font-mono text-[11.5px] font-bold uppercase tracking-[0.06em] text-ink"
          >
            {item.label} · couldn&apos;t load
          </span>
        ))}
      </div>

      <div className="pointer-events-none absolute bottom-[12px] left-[12px] flex flex-wrap items-center gap-[8px]">
        <span className="rounded-chip border-[2px] border-ink bg-porcelain px-[10px] py-[5px] font-mono text-[11.5px] font-bold uppercase tracking-[0.06em] text-ink">
          {HINT[tool]}
        </span>
        {loading > 0 && (
          <span className="rounded-chip border-[2px] border-ink bg-porcelain px-[10px] py-[5px]">
            <Spinner label={`Loading ${loading} model${loading === 1 ? "" : "s"}…`} />
          </span>
        )}
      </div>
    </>
  );
}
