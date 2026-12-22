import { motion } from "motion/react";

import { ButtonLink } from "@client/components/button";
import { Sketch } from "@client/components/sketch";
import type { JobView } from "@shared/api";

const list = (words: string[]) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`);
const different = (words: Array<string | null>) => [...new Set(words.filter((w) => w != null))];

/** What to know about the picked prints: a clash if there is one, or else their names. */
function about(jobs: JobView[]) {
  const filaments = different(jobs.map((j) => j.filament));
  if (filaments.length > 1) return `They want ${list(filaments)}. A plate prints in one filament.`;
  const colours = different(jobs.map((j) => j.colourName));
  if (colours.length > 1) return `They want ${list(colours)}. A plate prints in one colour.`;
  return list(jobs.length > 3 ? [...jobs.slice(0, 2).map((j) => j.title), `${jobs.length - 2} more`] : jobs.map((j) => j.title));
}

/** Slides up once something is ticked. */
export function PlateBar({ jobs }: { jobs: JobView[] }) {
  return (
    <motion.div initial={{ y: 160 }} animate={{ y: 0 }} exit={{ y: 180 }} transition={{ type: "spring", stiffness: 340, damping: 30 }} className="pointer-events-none fixed inset-x-0 bottom-5 z-30 flex justify-center px-4">
      <Sketch seed="plate bar" radius={14} shadow={6} fill="var(--color-ink)" shadowColour="var(--color-yellow)" className="pointer-events-auto flex w-full max-w-[46rem] flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4 text-page sm:flex-nowrap sm:px-7">
        <p className="line-clamp-2 min-w-0 flex-1 basis-[14rem] break-words font-bold leading-snug">{about(jobs)}</p>
        <ButtonLink to={`/plates/new?jobs=${jobs.map((j) => j.id).join(",")}`} size="l" icon="tray" fill="var(--color-yellow)" shadowColour="var(--color-pink)" className="w-full flex-none sm:w-auto">
          {`Put ${jobs.length} on a plate`}
        </ButtonLink>
      </Sketch>
    </motion.div>
  );
}
