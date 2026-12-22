import { Loopy } from "@client/components/loopy";
import { Mark, Page } from "@client/components/page";
import { Empty } from "@client/components/paper-card";
import { usePrinters } from "@client/lib/data";
import type { PrinterView } from "@shared/api";

import { PrinterCard } from "./printer-card";
import { doingOf, isFree } from "./words";

/** "1 printing, 1 free" */
function summary(printers: PrinterView[]) {
  if (!printers.some((p) => p.configured)) return "Set one up to send plates straight to it.";
  const count = (word: string, which: (p: PrinterView) => boolean) => ({ word, n: printers.filter(which).length });
  const counts = [count("printing", (p) => doingOf(p).doing === "printing"), count("paused", (p) => doingOf(p).doing === "paused"), count("free", (p) => isFree(p.live))];
  return (
    counts
      .filter(({ n }) => n > 0)
      .map(({ word, n }) => `${n} ${word}`)
      .join(", ") || "None of them is answering."
  );
}

/** The printers, and what each is up to right now. */
export default function Printers() {
  const { data: printers, error } = usePrinters();
  const failed = error && !printers;
  return (
    // A space holds the line's place until the printers are here.
    <Page area="printers" title="Printers" heading={failed ? undefined : <Mark>Printers</Mark>} lead={printers ? summary(printers) : "\u00a0"}>
      {failed ? (
        <Empty picture={<Loopy mood="sad" size={160} />} title="Could not get the printers">
          <p>{error.message}</p>
        </Empty>
      ) : (
        <ul className="card-grid two">
          {printers?.map((printer) => (
            <li key={printer.id} className="min-w-0">
              <PrinterCard printer={printer} />
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
