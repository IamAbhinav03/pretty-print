import { useMemo, useSyncExternalStore } from "react";
import { useSearchParams } from "react-router";

import { usePlates } from "@client/lib/api";
import { Button, ButtonLink } from "@client/ui/button";
import { EmptyState } from "@client/ui/scene/empty-state";
import { Page } from "@client/ui/shell";
import { Card } from "@client/ui/surface";
import { Tabs } from "@client/ui/tabs";
import type { PlateView } from "@shared/api";
import type { PlateStatus } from "@shared/status";

import { PlateCard, PlateCardSkeleton } from "./plate-card";

type Show = "active" | "printed" | "failed" | "all";

/** On the go, most urgent first. */
const ACTIVE: PlateStatus[] = ["printing", "sending", "ready", "slicing"];
const SHOWS: Show[] = ["active", "printed", "failed", "all"];

const matches = (show: Show, status: PlateStatus) =>
  show === "all" ? true : show === "active" ? ACTIVE.includes(status) : status === show;

/** "2 printing, 13 ready, 1 slicing. 2 failed." */
function summary(plates: PlateView[]) {
  const count = (s: PlateStatus) => plates.filter((p) => p.status === s).length;
  const going = ACTIVE.map((s) => [s, count(s)] as const)
    .filter(([, n]) => n > 0)
    .map(([s, n]) => `${n} ${s}`);
  const failed = count("failed");
  const first = going.length ? `${going.join(", ")}.` : "Nothing on the go right now.";
  return failed ? `${first} ${failed} failed.` : first;
}

/** True on a phone-narrow screen, where the full-size tabs do not fit in one row. */
function useNarrow() {
  const query = "(max-width: 420px)";
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
  );
}

/** Every plate, as cards: what is on the go first, then what printed or failed. */
export default function Plates() {
  const [params, setParams] = useSearchParams();
  const asked = params.get("show") as Show | null;
  const show: Show = asked && SHOWS.includes(asked) ? asked : "active";
  // One list with the taken-apart ones too, so every tab can be counted from it.
  const plates = usePlates({ includeCancelled: true });
  const narrow = useNarrow();

  const list = plates.data ?? [];
  const counts = useMemo(() => Object.fromEntries(SHOWS.map((s) => [s, list.filter((p) => matches(s, p.status)).length])) as Record<Show, number>, [list]);
  const shown = useMemo(() => {
    const picked = list.filter((p) => matches(show, p.status));
    // The server sends newest first; "on the go" sorts by how urgent, keeping that order within each.
    return show === "active" ? picked.sort((a, b) => ACTIVE.indexOf(a.status) - ACTIVE.indexOf(b.status)) : picked;
  }, [list, show]);

  const pick = (next: Show) =>
    setParams(
      (p) => {
        const out = new URLSearchParams(p);
        if (next === "active") out.delete("show");
        else out.set("show", next);
        return out;
      },
      { replace: true },
    );

  return (
    <Page
      title="Plates"
      scene="plates"
      lead={plates.data ? summary(plates.data) : plates.isPending ? "Getting the plates…" : undefined}
      actions={
        <ButtonLink to="/prints" kind="main" icon="plus">
          New plate
        </ButtonLink>
      }
    >
      {plates.error && !plates.data ? (
        <Card className="p-6">
          <EmptyState
            art="error"
            title="Could not get the plates"
            action={
              <Button icon="refresh" busy={plates.isFetching && "Trying"} onClick={() => void plates.refetch()}>
                Try again
              </Button>
            }
          >
            {plates.error.message}
          </EmptyState>
        </Card>
      ) : plates.data && plates.data.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            art="no-prints"
            title="No plates yet"
            action={
              <ButtonLink to="/prints" icon="table">
                Go to All prints
              </ButtonLink>
            }
          >
            Plates are made from waiting parts. Tick some in All prints, then choose Add to plate.
          </EmptyState>
        </Card>
      ) : (
        <>
          <div className="mb-5">
            <Tabs
              label="Show plates"
              size={narrow ? "s" : "m"}
              value={show}
              onChange={pick}
              items={[
                { value: "active", label: "Active", count: plates.data ? counts.active : undefined },
                { value: "printed", label: "Printed", count: plates.data ? counts.printed : undefined },
                { value: "failed", label: "Failed", count: plates.data ? counts.failed : undefined },
                { value: "all", label: "All", count: plates.data ? counts.all : undefined },
              ]}
            />
          </div>
          {!plates.data ? (
            <ul className="m-0 grid list-none grid-cols-1 gap-5 p-0 sm:grid-cols-2 xl:grid-cols-3" aria-busy>
              {Array.from({ length: 6 }, (_, i) => (
                <li key={i}>
                  <PlateCardSkeleton />
                </li>
              ))}
            </ul>
          ) : shown.length === 0 ? (
            <Card className="p-6">
              <Nothing show={show} />
            </Card>
          ) : (
            <ul className="m-0 grid list-none grid-cols-1 gap-5 p-0 sm:grid-cols-2 xl:grid-cols-3">
              {shown.map((plate) => (
                <li key={plate.id} className="min-w-0">
                  <PlateCard plate={plate} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Page>
  );
}

function Nothing({ show }: { show: Show }) {
  switch (show) {
    case "active":
      return (
        <EmptyState art="queue-empty" title="Nothing active">
          No plate is slicing, ready or printing. Make one from the waiting parts in All prints.
        </EmptyState>
      );
    case "printed":
      return (
        <EmptyState art="no-results" title="Nothing printed yet">
          Plates show up here once they come off the printer.
        </EmptyState>
      );
    case "failed":
      return (
        <EmptyState art="queue-empty" title="No failed plates">
          Every plate so far has sliced and printed.
        </EmptyState>
      );
    case "all":
      return <EmptyState art="no-results" title="No plates" />;
  }
}
