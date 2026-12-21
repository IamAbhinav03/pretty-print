import type { BufferGeometry } from "three";
import type { BoundsProblem } from "@/lib/geometry/arrange";
import { EMPTY_PAINT, maskToPaint, paintToMask, type SupportPaint } from "@/lib/geometry/paint";
import type { PlacedTransform } from "@/lib/geometry/placement";
import type { Quat, Vec2 } from "@/lib/geometry/types";

type PaintEntry = {
  geometry: BufferGeometry;
  mask: Uint8Array;
  /** The `paint` prop last seen for this model. */
  prop: SupportPaint | undefined;
  /** The lists last handed out through onPaintChange, so their round trip back as a prop is a no-op. */
  emitted: SupportPaint | undefined;
};

export type LayoutEntry = {
  placed: PlacedTransform;
  rotation: Quat;
  position: Vec2;
  problem: BoundsProblem;
};

/**
 * What the plate viewer knows that its parent may want on submit: the paint
 * masks (a byte per triangle) and where every loaded model sits. Shared by the
 * wrapper (for the imperative handle) and the canvas (which draws and edits).
 */
export class PlateStore {
  private paint = new Map<string, PaintEntry>();
  private layoutById = new Map<string, LayoutEntry>();
  private version = 0;
  private listeners = new Set<() => void>();

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getVersion = () => this.version;

  private bump() {
    this.version += 1;
    for (const listener of this.listeners) listener();
  }

  /**
   * The mask for a model. Made from `prop` the first time, and again only when
   * `prop` changes to something this viewer didn't hand out, so a parent that
   * stores onPaintChange's lists and passes them back costs nothing, and one
   * that never passes `paint` keeps what was painted.
   */
  maskFor(id: string, geometry: BufferGeometry, triangleCount: number, prop: SupportPaint | undefined): Uint8Array {
    const entry = this.paint.get(id);
    if (entry && entry.geometry === geometry && (prop === entry.prop || prop === entry.emitted)) {
      entry.prop = prop;
      return entry.mask;
    }
    const mask = paintToMask(prop, triangleCount);
    this.paint.set(id, { geometry, mask, prop, emitted: undefined });
    return mask;
  }

  /** After a stroke: the lists to hand out. */
  commit(id: string): SupportPaint | null {
    const entry = this.paint.get(id);
    if (!entry) return null;
    const paint = maskToPaint(entry.mask);
    entry.emitted = paint;
    return paint;
  }

  /** The current paint of a model; `fallback` (its prop) if it hasn't loaded yet. */
  paintOf(id: string, fallback?: SupportPaint): SupportPaint {
    const entry = this.paint.get(id);
    return entry ? maskToPaint(entry.mask) : (fallback ?? EMPTY_PAINT);
  }

  /** Wipe paint from one model or all. Returns the ids that had a mask. */
  clear(id?: string): string[] {
    const cleared: string[] = [];
    for (const [key, entry] of this.paint) {
      if (id !== undefined && key !== id) continue;
      entry.mask.fill(0);
      entry.emitted = { enforce: [], block: [] };
      cleared.push(key);
    }
    if (cleared.length) this.bump();
    return cleared;
  }

  /** Called by the canvas after each render with every loaded model's layout. */
  setLayout(entries: Map<string, LayoutEntry>) {
    this.layoutById = entries;
  }

  layout(id: string): LayoutEntry | undefined {
    return this.layoutById.get(id);
  }

  /** Tell the canvas to redraw (e.g. after the handle changed something). */
  touch() {
    this.bump();
  }
}
