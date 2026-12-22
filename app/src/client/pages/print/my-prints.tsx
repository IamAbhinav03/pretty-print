import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";

import { useJob, useJobs } from "@client/lib/api";
import { Button } from "@client/ui/button";
import { EmptyState } from "@client/ui/scene/empty-state";
import { Card, Skeleton } from "@client/ui/surface";
import { Tabs } from "@client/ui/tabs";
import type { JobView } from "@shared/api";

import { JobCard } from "./job-card";
import { CancelDialog, JobDrawer } from "./job-drawer";
import { useDrawPart } from "./pictures";
import { isFinished } from "./words";

type Shelf = "going" | "finished";

/** The right column: your prints, still on their way or finished. */
export function MyPrints({ fresh }: { fresh: string | null }) {
  const [shelf, setShelf] = useState<Shelf>("going");
  const [pages, setPages] = useState(1);
  const [open, setOpen] = useState<JobView | null>(null);
  const first = useJobs({ scope: "mine" });

  // Cancel from a card's right-click menu: the drawer's "Cancel this print?".
  const [cancelling, setCancelling] = useState<JobView | null>(null);
  const [asking, setAsking] = useState(false);
  const cancel = (job: JobView) => {
    setCancelling(job);
    setAsking(true);
  };

  // "/?job=J-7K3QX" (Open in My prints, from the queue) opens that print, on the shelf it sits on.
  const [params, setParams] = useSearchParams();
  const asked = params.get("job");
  const askedJob = useJob(asked);
  useEffect(() => {
    if (!asked || (!askedJob.data && !askedJob.error)) return;
    if (askedJob.data) {
      setOpen(askedJob.data);
      setShelf(isFinished(askedJob.data) ? "finished" : "going");
    }
    setParams(
      (now) => {
        const next = new URLSearchParams(now);
        next.delete("job");
        return next;
      },
      { replace: true },
    );
  }, [asked, askedJob.data, askedJob.error, setParams]);

  // The "done" count holds cancelled prints too; with rejected ones, that is everything finished.
  const counts = first.data?.counts;
  const finished = counts ? counts.done + counts.rejected : null;
  const going = counts ? counts.all - counts.done - counts.rejected : null;
  const more = first.data ? pages * first.data.pageSize < first.data.total : false;

  // A new print lands on "In progress".
  const [seen, setSeen] = useState(fresh);
  if (fresh !== seen) {
    setSeen(fresh);
    if (fresh) setShelf("going");
  }

  return (
    <section aria-labelledby="my-prints" className="min-w-0">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="my-prints" className="text-[1.15rem] font-bold">
          My prints
        </h2>
        <Tabs
          label="Which prints"
          size="s"
          value={shelf}
          onChange={setShelf}
          items={[
            { value: "going", label: "In progress", count: going ?? undefined },
            { value: "finished", label: "Finished", count: finished ?? undefined },
          ]}
        />
      </div>

      {first.isPending ? (
        <Loading />
      ) : first.isError ? (
        <Card className="px-4">
          <EmptyState
            art="error"
            size="s"
            title="Your prints did not load"
            action={
              <Button size="s" icon="refresh" onClick={() => void first.refetch()}>
                Try again
              </Button>
            }
          >
            {first.error.message}
          </EmptyState>
        </Card>
      ) : first.data.total === 0 ? (
        <Card className="px-4">
          <EmptyState art="no-prints" title="No prints yet">
            Your prints show up here once you send one. Add a file to start.
          </EmptyState>
        </Card>
      ) : (shelf === "going" ? going : finished) === 0 ? (
        <Card className="px-4">
          {shelf === "going" ? (
            <EmptyState art="queue-empty" size="s" title="Nothing on its way">
              Everything you sent is finished. Send another print whenever you like.
            </EmptyState>
          ) : (
            <EmptyState art="no-prints" size="s" title="Nothing finished yet">
              Prints move here once they are done, rejected or cancelled.
            </EmptyState>
          )}
        </Card>
      ) : (
        <>
          <ul className="m-0 flex list-none flex-col gap-3.5 p-0">
            <Shelved jobs={first.data.items} shelf={shelf} fresh={fresh} onOpen={setOpen} onCancel={cancel} />
            {Array.from({ length: pages - 1 }, (_, i) => (
              <MorePage key={i + 2} page={i + 2} shelf={shelf} fresh={fresh} onOpen={setOpen} onCancel={cancel} />
            ))}
          </ul>
          {more && (
            <div className="mt-4 flex justify-center">
              <Button size="s" icon="down" onClick={() => setPages((n) => n + 1)}>
                Show older prints
              </Button>
            </div>
          )}
        </>
      )}

      <JobDrawer job={open} onClose={() => setOpen(null)} />
      {cancelling && (
        <CancelDialog
          job={cancelling}
          open={asking}
          onClose={() => setAsking(false)}
          onDone={() => setOpen((o) => (o?.code === cancelling.code ? null : o))}
        />
      )}
    </section>
  );
}

function Shelved({ jobs, shelf, fresh, onOpen, onCancel }: { jobs: JobView[]; shelf: Shelf; fresh: string | null; onOpen: (job: JobView) => void; onCancel: (job: JobView) => void }) {
  const draw = useDrawPart(jobs.flatMap((j) => j.parts));
  return jobs
    .filter((j) => isFinished(j) === (shelf === "finished"))
    .map((job) => <JobCard key={job.code} job={job} fresh={job.code === fresh} onOpen={() => onOpen(job)} onCancel={() => onCancel(job)} draw={draw} />);
}

/** Older pages, for people with more than one page of prints. */
function MorePage({ page, ...rest }: { page: number; shelf: Shelf; fresh: string | null; onOpen: (job: JobView) => void; onCancel: (job: JobView) => void }) {
  const query = useJobs({ scope: "mine", page });
  if (query.isPending)
    return (
      <li className="list-none">
        <Skeleton className="h-24 w-full" />
      </li>
    );
  if (!query.data) return null;
  return <Shelved jobs={query.data.items} {...rest} />;
}

function Loading() {
  return (
    <div className="flex flex-col gap-3.5" aria-busy>
      <span className="sr-only" role="status">
        Loading your prints
      </span>
      {[0, 1, 2].map((i) => (
        <Card key={i} className="flex gap-4 p-4">
          <Skeleton className="size-[52px] flex-none" />
          <div className="flex flex-1 flex-col gap-2.5">
            <div className="flex justify-between gap-3">
              <Skeleton className="h-5 w-1/2" />
              <Skeleton className="h-5 w-20" />
            </div>
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/3" />
          </div>
        </Card>
      ))}
    </div>
  );
}
