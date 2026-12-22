import type { JobState, PlateStatus } from "./status";

/*
 * Where a job stands, worked out from where its copies are. Nothing here is
 * stored: a part has a quantity, and plates hold objects (one per copy).
 *
 *   printed   its objects on printed plates
 *   printing  on plates being sent or printing
 *   planned   on plates slicing or ready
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

/** One part: its quantity and the statuses of the plates its objects are on (one entry per object). */
export function partCounts(quantity: number, objectPlateStatuses: readonly PlateStatus[]): Counts {
  const counts = { printed: 0, printing: 0, planned: 0, waiting: 0, total: quantity };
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

export const JOB_STATUSES = ["queued", "partly_planned", "planned", "printing", "partly_printed", "done", "sent_back", "withdrawn"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const JOB_STATUS_LABEL: Record<JobStatus, string> = {
  queued: "In queue",
  partly_planned: "Partly planned",
  planned: "On a plate",
  printing: "Printing",
  partly_printed: "Partly printed",
  done: "Done",
  sent_back: "Sent back",
  withdrawn: "Withdrawn",
};

/** One line on what each status means for the person waiting. */
export const JOB_STATUS_HINT: Record<JobStatus, string> = {
  queued: "Waiting for its turn",
  partly_planned: "Some copies are on a plate, the rest are waiting",
  planned: "On a plate, waiting for a printer",
  printing: "On a printer right now",
  partly_printed: "Some copies are done, the rest are on their way",
  done: "Come and pick it up",
  sent_back: "Needs a fix before it can print",
  withdrawn: "Taken out of the queue",
};

/** A job's status from its state (what admins decided) and its parts' counts. */
export function jobStatus(state: JobState, counts: Counts): JobStatus {
  if (state === "withdrawn") return "withdrawn";
  if (state === "sent_back") return "sent_back";
  if (state === "done") return "done";
  if (counts.total > 0 && counts.printed >= counts.total) return "done";
  if (counts.printing > 0) return "printing";
  if (counts.printed > 0) return "partly_printed";
  if (counts.waiting >= counts.total) return "queued";
  if (counts.waiting === 0) return "planned";
  return "partly_planned";
}

/** Still in the line: an active job with copies nobody has put on a plate. */
export const isWaiting = (state: JobState, counts: Counts) => state === "active" && counts.waiting > 0;

/**
 * Places in the queue: active jobs with waiting copies, oldest first (ties by
 * code, so the order never flickers). 1 is next up.
 */
export function queuePlaces<J extends { id: string; code: string; state: JobState; createdAt: Date | string; counts: Counts }>(jobs: readonly J[]): Map<string, number> {
  const line = jobs
    .filter((j) => isWaiting(j.state, j.counts))
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() || a.code.localeCompare(b.code));
  return new Map(line.map((j, i) => [j.id, i + 1]));
}

/* ---------- the All prints filters ---------- */

export const JOB_FILTERS = ["in_review", "on_plate", "printing", "partly_printed", "done", "sent_back", "withdrawn", "all"] as const;
export type JobFilter = (typeof JOB_FILTERS)[number];

export const JOB_FILTER_LABEL: Record<JobFilter, string> = {
  in_review: "In review",
  on_plate: "On a plate",
  printing: "Printing",
  partly_printed: "Partly printed",
  done: "Done",
  sent_back: "Sent back",
  withdrawn: "Withdrawn",
  all: "All",
};

const FILTER_STATUSES: Record<Exclude<JobFilter, "all">, readonly JobStatus[]> = {
  in_review: ["queued", "partly_planned"],
  on_plate: ["planned"],
  printing: ["printing"],
  partly_printed: ["partly_printed"],
  done: ["done"],
  sent_back: ["sent_back"],
  withdrawn: ["withdrawn"],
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
