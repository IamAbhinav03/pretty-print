import { Component, Suspense, lazy, useState, type ReactNode } from "react";

import type { PlateDetail } from "@shared/api";

import { PlatePicture } from "../plates/plate-picture";

const BedView = lazy(() => import("./bed-view"));

/**
 * The plate, big. Its picture shows at once; the real thing, which you can
 * turn round, takes its place once it has loaded. If it cannot (a model is
 * gone, no 3D on this computer) the picture stays. Fills the box it is in.
 */
export function PlateStage({ plate }: { plate: PlateDetail }) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const fail = (error: unknown) => {
    console.warn(`Could not show ${plate.code} in 3D:`, error);
    setState("failed");
  };
  return (
    <div className="relative size-full">
      {state !== "ready" && <PlatePicture plate={plate} />}
      {state !== "failed" && (
        <Quietly onFail={fail}>
          <Suspense>
            <div
              role="img"
              aria-label={`${plate.code} in 3D. Drag to look round it.`}
              className={`absolute inset-0 cursor-grab active:cursor-grabbing ${state === "ready" ? "motion-safe:animate-[px-rise_220ms_ease-out]" : "opacity-0"}`}
            >
              <BedView plate={plate} onReady={() => setState("ready")} onFail={fail} />
            </div>
          </Suspense>
        </Quietly>
      )}
      {state === "ready" && <p className="pointer-events-none absolute bottom-2.5 right-3 text-[0.76rem] font-medium text-faint">Drag to turn it round</p>}
    </div>
  );
}

/** Keep a drawing that breaks from taking the page with it. */
class Quietly extends Component<{ onFail: (error: unknown) => void; children: ReactNode }, { broke: boolean }> {
  state = { broke: false };
  static getDerivedStateFromError() {
    return { broke: true };
  }
  componentDidCatch(error: unknown) {
    this.props.onFail(error);
  }
  render() {
    return this.state.broke ? null : this.props.children;
  }
}
