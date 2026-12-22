import { usePlates, usePrinters } from "@client/lib/api";
import { Button } from "@client/ui/button";
import { EmptyState } from "@client/ui/scene";
import { Page } from "@client/ui/shell";
import { Card, Skeleton } from "@client/ui/surface";
import type { PlateView, PrinterView } from "@shared/api";

import { PrinterCard } from "./printer-card";
import { onlineOf, summaryOf } from "./words";

/** The printers, what each is doing right now, and how Pretty Print reaches them. */
export default function Printers() {
  const printers = usePrinters();
  const plates = usePlates();

  // The plate on each printer's bed, and how many are sliced and waiting for it.
  const onBed = new Map<string, PlateView>();
  const ready = new Map<string, number>();
  for (const plate of plates.data ?? []) {
    if (plate.status === "printing" || plate.status === "sending") {
      const other = onBed.get(plate.printer.code);
      if (!other || (plate.sentAt ?? "") > (other.sentAt ?? "")) onBed.set(plate.printer.code, plate);
    }
    if (plate.status === "ready") ready.set(plate.printer.code, (ready.get(plate.printer.code) ?? 0) + 1);
  }
  const busy = (p: PrinterView) => {
    const live = onlineOf(p.live);
    return live ? ["RUNNING", "PREPARE", "SLICING", "PAUSE"].includes(live.gcodeState ?? "") : onBed.has(p.code);
  };

  const list = printers.data;
  return (
    <Page title="Printers" scene="printers" lead={list ? summaryOf(list, busy) : "\u00a0"}>
      {printers.error && !list ? (
        <Card className="p-6">
          <EmptyState
            art="error"
            title="Could not get the printers"
            action={
              <Button icon="refresh" onClick={() => void printers.refetch()} busy={printers.isFetching && "Trying"}>
                Try again
              </Button>
            }
          >
            {printers.error.message}
          </EmptyState>
        </Card>
      ) : !list ? (
        <ul className="m-0 grid list-none gap-5 p-0 lg:grid-cols-2" aria-busy aria-label="Loading the printers">
          {[0, 1].map((i) => (
            <li key={i} className="px px-card flex flex-col">
              <Skeleton className="h-[235px] lg:h-[304px]" />
              <div className="flex flex-col gap-3 p-6">
                <Skeleton className="h-7 w-32" />
                <Skeleton className="h-4 w-56" />
                <Skeleton className="mt-3 h-16 w-full" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            </li>
          ))}
        </ul>
      ) : list.length === 0 ? (
        <Card className="p-6">
          <EmptyState art="no-results" title="No printers yet">
            Printers are added when Pretty Print is installed. Ask whoever runs the server.
          </EmptyState>
        </Card>
      ) : (
        <ul className="m-0 grid list-none items-start gap-5 p-0 lg:grid-cols-2">
          {list.map((printer) => (
            <li key={printer.id} className="min-w-0 self-start">
              <PrinterCard printer={printer} plate={onBed.get(printer.code) ?? null} ready={ready.get(printer.code) ?? 0} />
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
