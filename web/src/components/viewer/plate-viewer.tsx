"use client";

import { useImperativeHandle, useState, type Ref } from "react";
import dynamic from "next/dynamic";
import { Spinner } from "@/components/ui";
import type { BoundsProblem } from "@/lib/geometry/arrange";
import { largestFlatRegion } from "@/lib/geometry/coplanar";
import { peekModel } from "@/lib/geometry/load";
import type { PaintBrush, SupportPaint } from "@/lib/geometry/paint";
import { layFlatRotation, matrixOf, placeModel } from "@/lib/geometry/placement";
import type { PrinterId } from "@/lib/geometry/printers";
import type { ModelFormat, Quat, Vec2 } from "@/lib/geometry/types";
import type { PlateTool } from "./orient-panel";
import { PlateStore } from "./plate-store";

export type { PlateTool } from "./orient-panel";
export type { PaintBrush, SupportPaint } from "@/lib/geometry/paint";
export { OrientPanel, PaintPanel, useToolShortcuts } from "./orient-panel";

export type PlateModel = {
  /** Unique on this plate. */
  id: string;
  /** The job it belongs to; defaults to `id`. */
  jobId?: string;
  url: string;
  format: ModelFormat;
  /** Any CSS colour. */
  colour: string;
  label: string;
  /** Quaternion [x, y, z, w] in slicer space, applied about the raw bbox centre. */
  rotation: Quat;
  /** Plate point under the rotated bbox centre, mm. Omit to have it auto-arranged. */
  position?: Vec2;
  /** Support paint, triangle indices in the file's order. */
  paint?: SupportPaint;
};

export type PlateChange = {
  rotation: Quat;
  position: Vec2;
  /** Column-major 4×4 (three's Matrix4.elements): raw mesh mm → plate mm, Z up, min z = 0. */
  matrix: number[];
};

export type PlateObject = {
  id: string;
  jobId: string;
  label: string;
  /** Null until the model has loaded. */
  matrix: number[] | null;
  paint: SupportPaint;
  rotation: Quat;
  /** Where it sits, including auto-arranged positions. Null until loaded. */
  position: Vec2 | null;
  problem: BoundsProblem;
  outOfBounds: boolean;
};

export type PlateViewerHandle = {
  /** Every model, in `models` order, as it stands now: what to send to the slicer. */
  getObjects(): PlateObject[];
  getObject(id: string): PlateObject | null;
  /** Wipe support paint from one model, or all; calls onPaintChange for each. */
  clearPaint(id?: string): void;
  /** Turn a model's largest flat face down. Calls onChange; false if it isn't loaded. */
  autoOrient(id: string): boolean;
};

export type PlateViewerProps = {
  printer: PrinterId;
  models: PlateModel[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** After a move, rotate or lay-flat (on release, not while dragging). */
  onChange: (id: string, change: PlateChange) => void;
  tool: PlateTool;
  /** Pixel height. Default 520. */
  height?: number;
  /** Paint tool brush. Default "enforce". */
  brush?: PaintBrush;
  /** Paint tool radius, mm. Default 3. */
  brushRadius?: number;
  /** At the end of each paint stroke, with the model's full lists. */
  onPaintChange?: (id: string, paint: SupportPaint) => void;
  /** When models without a position get auto-arranged; store these to keep them. */
  onArrange?: (positions: Record<string, Vec2>) => void;
  className?: string;
  ref?: Ref<PlateViewerHandle>;
};

export type PlateViewerCanvasProps = Omit<PlateViewerProps, "ref" | "height" | "className"> & { store: PlateStore };

// three and WebGL only exist in the browser: the canvas never renders on the server.
const PlateViewerCanvas = dynamic(() => import("./plate-viewer-canvas"), {
  ssr: false,
  loading: () => (
    <div className="absolute inset-0 flex items-center justify-center">
      <Spinner label="Setting out the plate…" />
    </div>
  ),
});

/**
 * The admin's plate: the printer's real bed with its zones, every model on it
 * (auto-arranged when it has no position), selection, out-of-bounds tint,
 * move / rotate gizmos, lay-flat by face and support painting.
 */
export function PlateViewer({ height = 520, className = "", ref, ...props }: PlateViewerProps) {
  const [store] = useState(() => new PlateStore());
  const { models, onChange, onPaintChange } = props;

  useImperativeHandle(ref, () => {
    const objectOf = (model: PlateModel): PlateObject => {
      const layout = store.layout(model.id);
      return {
        id: model.id,
        jobId: model.jobId ?? model.id,
        label: model.label,
        matrix: layout ? matrixOf(layout.placed) : null,
        paint: store.paintOf(model.id, model.paint),
        rotation: layout?.rotation ?? model.rotation,
        position: layout?.position ?? model.position ?? null,
        problem: layout?.problem ?? null,
        outOfBounds: Boolean(layout?.problem),
      };
    };
    return {
      getObjects: () => models.map(objectOf),
      getObject: (id) => {
        const model = models.find((m) => m.id === id);
        return model ? objectOf(model) : null;
      },
      clearPaint: (id) => {
        for (const cleared of store.clear(id)) onPaintChange?.(cleared, { enforce: [], block: [] });
      },
      autoOrient: (id) => {
        const model = models.find((m) => m.id === id);
        const loaded = model && peekModel(model.url, model.format);
        const layout = model && store.layout(id);
        if (!model || !loaded || !layout) return false;
        const face = largestFlatRegion(loaded.geometry);
        if (!face) return false;
        // From the file's own orientation, so the answer doesn't depend on earlier turns.
        const rotation = layFlatRotation(face.normal);
        const placed = placeModel(loaded, { rotation, position: layout.position });
        onChange(id, { rotation, position: layout.position, matrix: matrixOf(placed) });
        return true;
      },
    };
  }, [store, models, onChange, onPaintChange]);

  return (
    <div className={`relative w-full overflow-hidden bg-cream-2 ${className}`} style={{ height }}>
      <PlateViewerCanvas {...props} store={store} />
    </div>
  );
}

export default PlateViewer;
