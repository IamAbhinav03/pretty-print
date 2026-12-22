import { AnimatePresence } from "motion/react";

import { ButtonLink } from "@client/components/button";
import { Otto } from "@client/components/otto";
import { Page } from "@client/components/page";
import { Empty } from "@client/components/paper-card";
import { usePlates } from "@client/lib/data";
import type { PlateView } from "@shared/api";
import { PLATE_STATUS_LABEL, type PlateStatus } from "@shared/status";

import { PlateCard } from "./plate-card";

const ORDER: PlateStatus[] = ["printing", "sending", "ready", "slicing", "failed"];

/** "1 printing, 2 ready" */
function summary(open: PlateView[]) {
  if (open.length === 0) return "Every plate is done.";
  return ORDER.map((status) => ({ status, count: open.filter((p) => p.status === status).length }))
    .filter(({ count }) => count > 0)
    .map(({ status, count }) => `${count} ${PLATE_STATUS_LABEL[status].toLowerCase()}`)
    .join(", ");
}

/** Every plate, the ones that still need something first. */
export default function Plates() {
  const { data: plates, error } = usePlates();
  const open = plates?.filter((p) => p.status !== "printed") ?? [];
  const done = plates?.filter((p) => p.status === "printed") ?? [];
  const failed = error && !plates;
  const none = plates?.length === 0;

  return (
    // A space holds the line's place until the plates are here.
    <Page title="Plates" heading={failed || none ? undefined : "Plates"} lead={plates ? summary(open) : "\u00a0"}>
      {failed ? (
        <Empty picture={<Otto mood="sad" size={160} />} title="Could not get the plates">
          <p>{error.message}</p>
        </Empty>
      ) : none ? (
        <Empty picture={<Otto mood="napping" size={170} />} title="No plates yet">
          <p>Tick some prints in the queue and put them on a plate.</p>
          <ButtonLink to="/queue" kind="main" size="l">
            Go to the queue
          </ButtonLink>
        </Empty>
      ) : (
        <>
          <Cards plates={open} />
          {done.length > 0 && (
            <section aria-labelledby="done" className={open.length ? "mt-12" : ""}>
              <h2 id="done" className="mb-5 text-[1.4rem]">
                Done
              </h2>
              <Cards plates={done} />
            </section>
          )}
        </>
      )}
    </Page>
  );
}

function Cards({ plates }: { plates: PlateView[] }) {
  return (
    <ul className="card-grid">
      <AnimatePresence>
        {plates.map((plate, i) => (
          <li key={plate.id} className="min-w-0">
            <PlateCard plate={plate} index={i} />
          </li>
        ))}
      </AnimatePresence>
    </ul>
  );
}
