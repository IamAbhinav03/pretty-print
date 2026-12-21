"use client";

import dynamic from "next/dynamic";
import { Spinner } from "@/components/ui";
import type { PrinterId } from "@/lib/geometry/printers";
import type { ModelFormat } from "@/lib/geometry/types";

export type ModelMeasurement = {
  /** The model's bbox as the file places it, in mm. */
  size: { x: number; y: number; z: number };
  triangles: number;
};

export type ModelPreviewProps = {
  /** Where to fetch the file (same origin). */
  url: string;
  format: ModelFormat;
  /** The wish colour, any CSS colour. */
  colour: string;
  /** Whose plate to stand it on. Default P2S. */
  printer?: PrinterId;
  /** Pixel height of the viewer. Default 360. Width fills the parent. */
  height?: number;
  /** Extra classes for the outer box (it has no border of its own, so it sits flush in a Panel). */
  className?: string;
  /** For the accessible label. */
  fileName?: string;
  /** Once, when the model has loaded. */
  onMeasured?: (measurement: ModelMeasurement) => void;
  /** When the file can't be fetched or read; the message is fit to show. */
  onError?: (message: string) => void;
};

// three and WebGL only exist in the browser: the canvas never renders on the server.
const ModelPreviewCanvas = dynamic(() => import("./model-preview-canvas"), {
  ssr: false,
  loading: () => (
    <div className="absolute inset-0 flex items-center justify-center">
      <Spinner label="Warming up the plate…" />
    </div>
  ),
});

/**
 * One model on the printer's plate: auto-framed, drag to orbit, a slow spin
 * until the first touch (none with reduced motion), with loading and error
 * states and a size readout.
 */
export function ModelPreview({ height = 360, className = "", ...props }: ModelPreviewProps) {
  return (
    <div className={`relative w-full overflow-hidden bg-cream-2 ${className}`} style={{ height }}>
      <ModelPreviewCanvas {...props} />
    </div>
  );
}

export default ModelPreview;
