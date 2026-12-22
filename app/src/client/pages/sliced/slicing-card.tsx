import { useEffect, useState, type ReactNode } from "react";

import { useSlicing } from "@client/lib/api";
import { Creature } from "@client/ui/creature";
import { PercentBar } from "@client/ui/progress";
import { PLATE_LABEL, PLATE_TONE, TONE_CLASS } from "@client/ui/status";
import type { PlateView, SlicingView } from "@shared/api";

/** "42 s", "3 min 05 s". */
export function soFar(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  return m < 60 ? `${m} min ${String(s % 60).padStart(2, "0")} s` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`;
}

/** The time since `from`, ticking once a second. */
function useSince(from: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!from) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [from]);
  return from ? now - Date.parse(from) : null;
}

/** "2 ahead in the slicer" and friends. */
export function aheadWords(ahead: number | null) {
  if (ahead == null) return "Waiting its turn in the slicer";
  if (ahead === 0) return "Next in the slicer";
  return `${ahead} ahead in the slicer`;
}

/**
 * Where a plate is up to, in a word or two for a tab: "42%", "Waiting",
 * "Sliced", "Failed", "Not sliced", "Printing". A dot in its status colour
 * goes with the word, never instead of it.
 */
export function SliceWord({ plate }: { plate: PlateView | undefined }) {
  const slicing = useSlicing(plate?.code, plate?.status === "slicing");
  const tone = plate ? TONE_CLASS[PLATE_TONE[plate.status]] : null;
  const word = !plate
    ? "…"
    : plate.status === "slicing"
      ? slicing.data?.state === "slicing"
        ? `${Math.round(slicing.data.percent ?? 0)}%`
        : "Waiting"
      : plate.status === "failed" && !plate.hasFile
        ? "Failed"
        : plate.status === "ready" && plate.hasFile
          ? "Sliced"
          : PLATE_LABEL[plate.status];
  return (
    <span className={`inline-flex items-center gap-1 text-[0.76rem] font-semibold ${tone?.text ?? "text-quiet"}`}>
      {tone && <span aria-hidden className={`size-[7px] rounded-full ${tone.dot}`} />}
      <span className="tnum">{word}</span>
    </span>
  );
}

/**
 * A plate being sliced: its critter at work, a marker bar, how many are
 * ahead or which step it is on, and the time so far. `seed` picks the
 * critter (the plate's id gives each plate its own).
 */
export function SlicingCard({ code, seed, slicing, again, action, compact }: { code: string; seed: string; slicing: SlicingView | undefined; /** Sliced before: "slicing it again". */ again?: boolean; action?: ReactNode; compact?: boolean }) {
  const state = slicing?.state ?? "waiting";
  const waiting = state === "waiting";
  const percent = waiting ? 0 : (slicing?.percent ?? 0);
  const since = useSince(slicing?.queuedAt ?? slicing?.startedAt ?? null);
  const title = waiting ? "Waiting for the slicer" : again ? `Slicing ${code} again` : `Slicing ${code}`;
  const line = waiting ? aheadWords(slicing?.ahead ?? null) : (slicing?.stage ?? "Getting started");

  return (
    <div className={`flex flex-col gap-4 ${compact ? "" : "sm:gap-5"}`} role="status" aria-live="polite" aria-label={`${title}. ${line}.`}>
      <div className="flex items-center gap-4">
        <span className="relative grid size-[72px] flex-none place-items-center">
          <Creature seed={seed} size={compact ? 48 : 72} pose={waiting ? "sleep" : "walk"} title={waiting ? "Napping until its turn" : "Slicing away"} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[1.15rem] font-bold leading-tight">
            {waiting ? (
              title
            ) : (
              <>
                Slicing <span className="font-mono">{code}</span>
                {again ? " again" : ""}
              </>
            )}
          </h2>
          <p className="mt-1 text-[0.92rem] leading-snug text-quiet">{line}</p>
        </div>
        {!waiting && <span className="tnum font-hand text-[2.1rem] font-bold leading-none text-text">{Math.round(percent)}%</span>}
      </div>
      <PercentBar percent={percent} />
      <p className="tnum flex flex-wrap justify-between gap-x-4 gap-y-1 font-mono text-[0.8rem] text-quiet">
        <span>{since != null ? `${soFar(since)} so far` : "Starting"}</span>
        <span>{waiting ? "You can leave this page" : slicing?.real === false ? "About this far" : "Updates by itself"}</span>
      </p>
      {action}
    </div>
  );
}
