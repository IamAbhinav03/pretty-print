import type { JobState, PlateStatus } from "./status";

/*
 * Where a job stands, worked out from where its copies are. Nothing here is
 * stored: a part has a quantity, and plates hold objects (one per copy).
 *
 *   printed   its objects on printed plates
 *   printing  on plates being sent or printing
 *   planned   on plates not sliced yet, slicing or ready
 *   waiting   the rest of the quantity
 *
 * Failed and taken-apart plates do not count, so their copies are waiting
 * again by themselves.
 *
 * Pure: shared by the server, the screens and the tests.
 */

export type CopyState = "printed" | "printing" | "planned" | "waiting";

/** What a copy on a plate in each status counts as. Null: it does not count. */
export const PLATE_COUNTS_AS: Record<PlateStatus, Exclude<CopyState, "waiting"> | null> = {
  draft: "planned",
  slicing: "planned",
  ready: "planned",
  sending: "printing",
  printing: "printing",
  printed: "printed",
  failed: null,
  cancelled: null,
};

/** Plates that hold copies: what is checked when copies are put on a plate. */
export const HOLDING_PLATE_STATUSES = (Object.keys(PLATE_COUNTS_AS) as PlateStatus[]).filter((s) => PLATE_COUNTS_AS[s]);

export type Counts = { printed: number; printing: number; planned: number; waiting: number; total: number };

export const NO_COUNTS: Counts = { printed: 0, printing: 0, planned: 0, waiting: 0, total: 0 };

/** One part: its quantity, the statuses of the plates its objects are on (one entry per object), and copies printed by hand (they count as printed). */
export function partCounts(quantity: number, objectPlateStatuses: readonly PlateStatus[], printedByHand = 0): Counts {
  const counts = { printed: Math.max(0, printedByHand), printing: 0, planned: 0, waiting: 0, total: quantity };
  for (const status of objectPlateStatuses) {
    const as = PLATE_COUNTS_AS[status];
    if (as) counts[as] += 1;
  }
  counts.waiting = Math.max(0, quantity - counts.printed - counts.printing - counts.planned);
  return counts;
}

export function addCounts(list: readonly Counts[]): Counts {
  return list.reduce(
    (sum, c) => ({
      printed: sum.printed + c.printed,
      printing: sum.printing + c.printing,
      planned: sum.planned + c.planned,
      waiting: sum.waiting + c.waiting,
      total: sum.total + c.total,
    }),
    { ...NO_COUNTS },
  );
}

export const JOB_STATUSES = ["in_review", "queued", "partly_planned", "planned", "printing", "partly_printed", "done", "rejected", "withdrawn"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

/**
 * The words. Whether copies are on a plate yet is the admins' business: to
 * everyone else (the queue, people's own prints) a print that is not
 * printing is simply in review or in the queue.
 */
export const JOB_STATUS_LABEL: Record<JobStatus, string> = {
  in_review: "In review",
  queued: "In queue",
  partly_planned: "In queue",
  planned: "In queue",
  printing: "Printing",
  partly_printed: "Partly printed",
  done: "Done",
  rejected: "Rejected",
  withdrawn: "Cancelled",
};

/** One line on what each status means for the person waiting. */
export const JOB_STATUS_HINT: Record<JobStatus, string> = {
  in_review: "Waiting for an admin to check it",
  queued: "Waiting for its turn",
  partly_planned: "Waiting for its turn",
  planned: "Waiting for its turn",
  printing: "On a printer right now",
  partly_printed: "Some copies are done, the rest are on their way",
  done: "Come and pick it up",
  rejected: "An admin could not print it",
  withdrawn: "Cancelled: it will not be printed",
};

/** A job's status from its state (what admins decided) and its parts' counts. */
export function jobStatus(state: JobState, counts: Counts): JobStatus {
  if (state === "review") return "in_review";
  // Sent back is the same as rejected now (old rows were moved; this is a safety net).
  if (state === "rejected" || state === "sent_back") return "rejected";
  if (state === "withdrawn") return "withdrawn";
  if (state === "done") return "done";
  if (counts.total > 0 && counts.printed >= counts.total) return "done";
  if (counts.printing > 0) return "printing";
  if (counts.printed > 0) return "partly_printed";
  if (counts.waiting >= counts.total) return "queued";
  if (counts.waiting === 0) return "planned";
  return "partly_planned";
}

/** Still in the line: an approved job with copies not yet on a printer (waiting, or quietly on a plate). */
export const isWaiting = (state: JobState, counts: Counts) => state === "active" && counts.waiting + counts.planned > 0;

/**
 * Places in the queue: approved jobs with copies not yet on a printer. Ones
 * already laid out on a plate are nearest the front (they print next), then
 * the rest oldest first; ties by code, so the order never flickers. 1 is
 * next up.
 */
export function queuePlaces<J extends { id: string; code: string; state: JobState; createdAt: Date | string; counts: Counts }>(jobs: readonly J[]): Map<string, number> {
  const line = jobs
    .filter((j) => isWaiting(j.state, j.counts))
    .sort(
      (a, b) =>
        Number(b.counts.planned > 0) - Number(a.counts.planned > 0) ||
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() ||
        a.code.localeCompare(b.code),
    );
  return new Map(line.map((j, i) => [j.id, i + 1]));
}

/* ---------- the All prints filters ---------- */

/**
 * "waiting" and "printable" are not tabs. "waiting" is approved jobs with
 * copies nobody has put on a plate yet. "printable" is what the plate
 * builder's job search lists: every job that can go on a plate, in the queue
 * or done (as extra copies, once nothing of it is waiting).
 */
export const JOB_FILTERS = ["in_review", "in_queue", "printing", "done", "rejected", "all", "waiting", "printable"] as const;
export type JobFilter = (typeof JOB_FILTERS)[number];

/** The tabs on All prints, in order. Partly printed counts as printing; Completed holds done and cancelled prints. */
export const JOB_FILTER_TABS = ["in_review", "rejected", "in_queue", "printing", "done", "all"] as const satisfies readonly JobFilter[];

export const JOB_FILTER_LABEL: Record<JobFilter, string> = {
  in_review: "In review",
  in_queue: "In queue",
  printing: "Printing",
  done: "Completed",
  rejected: "Rejected",
  all: "All",
  waiting: "Waiting for a plate",
  printable: "Can go on a plate",
};

const FILTER_STATUSES: Record<Exclude<JobFilter, "all">, readonly JobStatus[]> = {
  in_review: ["in_review"],
  in_queue: ["queued", "partly_planned", "planned"],
  printing: ["printing", "partly_printed"],
  done: ["done", "withdrawn"],
  rejected: ["rejected"],
  waiting: ["queued", "partly_planned"],
  // In the queue (whatever its copies are doing) or done: not in review, rejected or cancelled.
  printable: ["queued", "partly_planned", "planned", "printing", "partly_printed", "done"],
};

export const matchesFilter = (status: JobStatus, filter: JobFilter) => filter === "all" || FILTER_STATUSES[filter].includes(status);

/* ---------- plates, one per filament ---------- */

export type FilamentKey = { material: string; colourName: string };

export const filamentKey = (f: FilamentKey) => `${f.material}·${f.colourName}`;

/**
 * Parts sorted into groups that can share a plate: same material and colour.
 * Groups keep the order their first part came in.
 */
export function groupByFilament<P extends FilamentKey>(parts: readonly P[]): Array<FilamentKey & { key: string; parts: P[] }> {
  const groups = new Map<string, FilamentKey & { key: string; parts: P[] }>();
  for (const part of parts) {
    const key = filamentKey(part);
    let group = groups.get(key);
    if (!group) groups.set(key, (group = { key, material: part.material, colourName: part.colourName, parts: [] }));
    group.parts.push(part);
  }
  return [...groups.values()];
}
