import { AnimatePresence, motion } from "motion/react";
import { Suspense, lazy } from "react";

import { Button } from "@client/components/button";
import { Otto } from "@client/components/otto";
import { Sheet } from "@client/components/sheet";
import { panelFor } from "@client/lib/panel";
import { formatGrams } from "@shared/format";
import type { LoadedModel } from "@shared/geometry/types";

import type { ModelFile } from "./use-model-file";

const ModelDrawing = lazy(() => import("@client/components/model-drawing"));

type PanelProps = {
  chosen: ModelFile;
  uploaded: boolean;
  /** How much has gone up, 0 to 1. */
  fraction: number;
  title: string;
  /** The picked plastic, once there is one. */
  hex: string | undefined;
  /** Null when it could not be weighed or no filament is picked. */
  grams: number | null;
  weighing: boolean;
  /** Another file is being dragged over the window. */
  over: boolean;
  onLoaded: (model: LoadedModel) => void;
  onSwap: () => void;
  locked: boolean;
};

/** The model, big, in the colour it will be printed in. */
export function ModelPanel({ chosen, uploaded, fraction, title, hex, grams, weighing, over, onLoaded, onSwap, locked }: PanelProps) {
  return (
    <Sheet radius={14} shadow={4} cap={panelFor(hex)} className="pop-in flex h-full flex-col">
      <div data-cap className="squared relative h-[min(46dvh,22rem)] flex-none lg:h-auto lg:min-h-[30rem] lg:flex-1">
        <div className="absolute inset-0 p-2">
          {uploaded ? (
            <Suspense fallback={<Waiting thread={hex} />}>
              <ModelDrawing url={chosen.url} format={chosen.format} colour={hex ?? "#ffffff"} label={title || chosen.file.name} onLoaded={onLoaded} className="size-full" />
            </Suspense>
          ) : (
            <Uploading name={chosen.file.name} fraction={fraction} thread={hex} />
          )}
        </div>
        <AnimatePresence>
          {over && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-5">
              <Sheet dashed fill="#cdf2e8" className="flex size-full flex-col items-center justify-center gap-4 display text-[1.5rem]">
                <Otto mood="hungry" size={150} colour={hex} />
                Drop it to swap
              </Sheet>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="flex items-center justify-between gap-4 px-5 py-3.5">
        <div className="min-w-0">
          <p className="code truncate">{chosen.file.name}</p>
          <p className="text-pencil" aria-live="polite">
            {grams != null ? (
              <>
                About <span className="code">{formatGrams(grams)}</span> each
              </>
            ) : weighing ? (
              "Weighing it"
            ) : null}
          </p>
        </div>
        <Button icon="file" onClick={onSwap} disabled={locked} className="flex-none">
          Swap file
        </Button>
      </div>
    </Sheet>
  );
}

const Waiting = ({ thread }: { thread?: string }) => (
  <div className="grid size-full place-items-center">
    <Otto mood="chewing" size={130} colour={thread} />
  </div>
);

/** The bar fills as the file goes up. */
function Uploading({ name, fraction, thread }: { name: string; fraction: number; thread?: string }) {
  const percent = Math.round(fraction * 100);
  return (
    <div className="flex size-full flex-col items-center justify-center gap-4 px-6 text-center">
      <Otto mood="chewing" size={150} colour={thread} />
      <p className="max-w-full break-words text-[1.1rem] font-semibold">Uploading {name}</p>
      <Sheet radius="full" role="progressbar" aria-label="Upload" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="h-[20px] w-full max-w-[18rem] p-[5px]">
        <div className="h-full rounded-full transition-[width] duration-200" style={{ width: `${Math.max(6, percent)}%`, background: thread ?? "var(--color-pink)" }} />
      </Sheet>
    </div>
  );
}
