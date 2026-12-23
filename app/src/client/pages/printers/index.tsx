import { usePrinters } from "@client/lib/api";
import { Button, ButtonLink } from "@client/ui/button";
import { EmptyState } from "@client/ui/scene";
import { Page } from "@client/ui/shell";
import { Card, Skeleton } from "@client/ui/surface";
import type { PrinterView } from "@shared/api";

import { PrinterCard } from "./printer-card";
import { SyncButton } from "./sync-button";
import { onPrinter, onlineOf, summaryOf } from "./words";

/** The printers, what each is doing right now, and how Pretty Print reaches them. */
export default function Printers() {
  const printers = usePrinters();

  const busy = (p: PrinterView) => {
    const live = onlineOf(p.live);
    return live ? ["RUNNING", "PREPARE", "SLICING", "PAUSE"].includes(live.gcodeState ?? "") : onPrinter(p.job);
  };

  const list = printers.data;
  return (
    <Page
      title="Printers"
      scene="printers"
      lead={list ? summaryOf(list, busy) : "\u00a0"}
      actions={
        <>
          {list && <SyncButton printers={list} label="Sync all" size="m" />}
          <ButtonLink to="/printers/settings" icon="gear">
            Settings
          </ButtonLink>
        </>
      }
    >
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
          <EmptyState
            art="no-results"
            title="No printers yet"
            action={
              <ButtonLink to="/printers/settings" kind="main" icon="plus">
                Add printers
              </ButtonLink>
            }
          >
            Add the printers your makerspace has in Settings.
          </EmptyState>
        </Card>
      ) : (
        <ul className="m-0 grid list-none items-start gap-5 p-0 lg:grid-cols-2 xl:grid-cols-3">
          {list.map((printer) => (
            <li key={printer.id} className="min-w-0 self-start">
              <PrinterCard printer={printer} />
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
