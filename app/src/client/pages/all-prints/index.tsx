import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router";

import type { JobView, PartView } from "@shared/api";
import { JOB_FILTER_LABEL, type JobFilter } from "@shared/progress";
import { useJobs, useUpdateJob } from "@client/lib/api";
import { Button } from "@client/ui/button";
import { cheerBuddy, sadBuddy } from "@client/ui/creature";
import { DataTable, Pager, SelectionBar } from "@client/ui/data-table";
import { EmptyState } from "@client/ui/scene";
import { Page } from "@client/ui/shell";
import { Card } from "@client/ui/surface";
import { useToast } from "@client/ui/toast";

import { JobDrawer, type DrawerFocus } from "./job-drawer";
import { jobMenu } from "./menu";
import { DEFAULT_FILTER, useListParams, useSearchText } from "./params";
import { FailPlateDialog } from "@client/pages/plates/fail-plate";

import { RejectDialog, type RejectTarget } from "./reject";
import { jobLock, plural } from "./rules";
import { useSelection } from "./selection";
import { headingSort, jobColumns, partRows, sortFromHeading } from "./table";
import { useDrawPart } from "./thumbs";
import { Toolbar } from "./toolbar";

const NO_ROWS: JobView[] = [];

/** What each tab says when it has nothing, and how a search inside it reads. */
const EMPTY: Record<JobFilter, { title: string; text: string; within: string }> = {
  in_review: { title: "Nothing to check", text: "New prints show up here as people send them. Approve one to add it to the queue.", within: "in review " },
  in_queue: { title: "The queue is empty", text: "Approved prints wait here until they go on a printer.", within: "in the queue " },
  printing: { title: "Nothing is printing", text: "Prints on a printer show up here.", within: "printing " },
  done: { title: "Nothing completed", text: "Finished and cancelled prints show up here.", within: "completed " },
  rejected: { title: "Nothing rejected", text: "Prints that will not be printed show up here.", within: "rejected " },
  all: { title: "No prints yet", text: "Prints show up here as people send them.", within: "" },
  waiting: { title: "Nothing waiting for a plate", text: "Approved prints with copies not on a plate show up here.", within: "waiting for a plate " },
  printable: { title: "Nothing to put on a plate", text: "Prints in the queue or done show up here.", within: "in the queue or done " },
};

/**
 * Admins: every print from everyone. Filter, search, open one to see it in
 * full, or tick parts and put them on a plate (again, if they were printed).
 */
export default function AllPrints() {
  const navigate = useNavigate();
  const { params, set, filtered } = useListParams();
  const [text, setText] = useSearchText(params.q, (q) => set({ q }, { replace: true }));

  const jobs = useJobs({
    scope: "all",
    status: params.filter,
    q: params.q || undefined,
    material: params.material ?? undefined,
    colour: params.colour ?? undefined,
    sort: params.sort,
    page: params.page,
  });
  const rows = jobs.data?.items ?? NO_ROWS;
  const pages = jobs.data ? Math.max(1, Math.ceil(jobs.data.total / jobs.data.pageSize)) : 1;

  // Opened on the default tab with nothing in review: start on In queue instead. Only on arrival, so
  // clicking In review later still shows the empty tab.
  const arrivedOnDefault = useRef(!new URLSearchParams(window.location.search).has("status"));
  useEffect(() => {
    // Wait for this visit's own answer: the cached list from an earlier visit can be out of date.
    if (!arrivedOnDefault.current || !jobs.data || jobs.isPlaceholderData || !jobs.isFetchedAfterMount || jobs.isFetching) return;
    arrivedOnDefault.current = false;
    if (params.filter === "in_review" && jobs.data.counts.in_review === 0) set({ filter: "in_queue" }, { replace: true });
  }, [jobs.data, jobs.isPlaceholderData, jobs.isFetchedAfterMount, jobs.isFetching, params.filter, set]);

  // A page past the end (the list shrank, or an old link): go to the last one.
  useEffect(() => {
    if (jobs.data && !jobs.isPlaceholderData && params.page > pages) set({ page: pages }, { replace: true });
  }, [jobs.data, jobs.isPlaceholderData, params.page, pages, set]);

  const selection = useSelection(rows);
  const draw = useDrawPart();
  const columns = useMemo(() => jobColumns(draw), [draw]);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [rejecting, setRejecting] = useState<RejectTarget[] | null>(null);
  const [failing, setFailing] = useState<string | null>(null);
  // A menu asked for one part of a print: open it there, at the count by hand or the reject form.
  const [focus, setFocus] = useState<DrawerFocus | null>(null);
  const openAt = (job: JobView, part: PartView, what: DrawerFocus["what"]) => {
    setFocus({ part: part.code, what, at: Date.now() });
    set({ job: job.code }, { replace: true });
  };
  const top = useRef<HTMLDivElement>(null);

  const clearFilters = () => {
    setText("");
    set({ q: "", material: null, colour: null });
  };

  const addToPlate = () => navigate(`/plates/new?parts=${[...selection.picked.keys()].join(",")}`);

  // Approving from a row's menu says the same as the drawer's Approve.
  const toast = useToast();
  const update = useUpdateJob();
  const approve = (job: JobView) =>
    update.mutate(
      { code: job.code, state: "active" },
      {
        onSuccess: () => {
          cheerBuddy();
          toast.say(`${job.code} is approved and in the queue.`);
        },
        onError: (e) => {
          sadBuddy();
          toast.oops(e);
        },
      },
    );
  const rowMenu = (job: JobView) =>
    jobMenu(job, selection.jobChecked(job), {
      open: () => set({ job: job.code }, { replace: true }),
      approve: () => approve(job),
      reject: () => setRejecting([{ code: job.code, title: job.title, owner: job.owner.name }]),
      pick: (on) => selection.toggleJob(job, on, false),
      failPlate: setFailing,
      byHand: (part) => openAt(job, part, "hand"),
      rejectFile: (part) => openAt(job, part, "reject"),
    });

  const empty = filtered ? (
    <EmptyState
      art="no-results"
      title="No prints match"
      size="s"
      action={
        <Button icon="x" onClick={clearFilters}>
          Clear filters
        </Button>
      }
    >
      Nothing {EMPTY[params.filter].within}matches that search. Try another name or code.
    </EmptyState>
  ) : (
    <EmptyState
      art={params.filter === DEFAULT_FILTER ? "queue-empty" : "no-results"}
      title={EMPTY[params.filter].title}
      size="s"
      action={
        params.filter !== "all" && (
          <Button icon="table" onClick={() => set({ filter: "all" })}>
            Show all prints
          </Button>
        )
      }
    >
      {EMPTY[params.filter].text}
    </EmptyState>
  );

  return (
    <Page title="All prints" lead="Every print from everyone. Tick parts to put them on a plate, even ones printed before." scene="prints" wide>
      <div ref={top} className="scroll-mt-6" />
      <Toolbar
        params={params}
        counts={jobs.data?.counts}
        text={text}
        onText={setText}
        set={(patch) => set(patch)}
        filtered={filtered}
        onClear={clearFilters}
      />

      {jobs.error && !jobs.data ? (
        <Card className="p-6">
          <EmptyState
            art="error"
            title="The prints did not load"
            action={
              <Button icon="refresh" onClick={() => void jobs.refetch()} busy={jobs.isFetching && "Trying"}>
                Try again
              </Button>
            }
          >
            {jobs.error.message}
          </EmptyState>
        </Card>
      ) : (
        <div className={`transition-opacity ${jobs.isPlaceholderData ? "opacity-60" : ""}`} aria-busy={jobs.isFetching || undefined}>
          <DataTable
            caption={`All prints: ${JOB_FILTER_LABEL[params.filter]}`}
            minWidth="52rem"
            rows={rows}
            rowKey={(j) => j.code}
            columns={columns}
            loading={jobs.isPending}
            empty={empty}
            sort={headingSort(params.sort)}
            onSort={(s) => set({ sort: sortFromHeading(s) })}
            active={params.job}
            onRowClick={(j) => set({ job: j.code }, { replace: true })}
            rowMenu={rowMenu}
            open={open}
            onOpenToggle={(key) =>
              setOpen((s) => {
                const next = new Set(s);
                if (!next.delete(key)) next.add(key);
                return next;
              })
            }
            select={{
              checked: selection.jobChecked,
              onToggle: selection.toggleJob,
              all: selection.all,
              onAll: selection.onAll,
              allDisabled: selection.allDisabled,
              label: (j) => `Pick ${j.code}, ${j.title}, for a plate`,
              disabled: jobLock,
            }}
            subRows={(j) => partRows(j, selection, draw, (p) => ({ byHand: () => openAt(j, p, "hand"), reject: () => openAt(j, p, "reject") }))}
          />
          {jobs.data && rows.length > 0 && (
            <Pager
              page={params.page}
              pages={pages}
              total={jobs.data.total}
              noun={jobs.data.total === 1 ? "print" : "prints"}
              onPage={(page) => {
                set({ page });
                top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            />
          )}
        </div>
      )}

      {/* On the body, so it rides above the walking buddy (the page is its own layer). */}
      {createPortal(
        <SelectionBar
          count={selection.count}
          onClear={selection.clear}
          summary={
            <span>
              {selection.count === 1 ? "part" : "parts"} from <b>{plural(selection.jobs.length, "print")}</b>
            </span>
          }
        >
          <Button kind="main" size="s" icon="plate" onClick={addToPlate}>
            Add to plate
          </Button>
          <Button kind="dark" size="s" icon="x" onClick={() => setRejecting(selection.jobs)}>
            {selection.jobs.length === 1 ? "Reject print" : "Reject prints"}
          </Button>
        </SelectionBar>,
        document.body,
      )}

      <JobDrawer
        code={params.job}
        seed={rows.find((r) => r.code === params.job)}
        focus={focus}
        onClose={() => set({ job: null }, { replace: true })}
        onReject={(job) => setRejecting([job])}
      />

      <FailPlateDialog plates={failing ? [{ code: failing }] : []} open={failing != null} onClose={() => setFailing(null)} />
      <RejectDialog jobs={rejecting} onClose={() => setRejecting(null)} onRejected={(codes) => selection.drop(codes)} />
    </Page>
  );
}
