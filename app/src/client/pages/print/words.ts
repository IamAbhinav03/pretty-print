import type { CopyView, JobView, PartView } from "@shared/api";
import type { ModelFormat } from "@shared/geometry/types";

/** "monitor_arm-hook_v3.stl" becomes "Monitor arm hook v3". */
export function nameFrom(file: string) {
  const name = file
    .replace(/\.(stl|3mf)$/i, "")
    .replace(/[_\-.\s]+/g, " ")
    .trim()
    .slice(0, 120);
  return name ? name[0]!.toUpperCase() + name.slice(1) : "";
}

export const formatOf = (name: string): ModelFormat | null => (/\.stl$/i.test(name) ? "stl" : /\.3mf$/i.test(name) ? "3mf" : null);

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Still on its way, or waiting on its owner: everything that is not done or withdrawn. */
export const isFinished = (job: Pick<JobView, "status">) => job.status === "done" || job.status === "withdrawn";

/** The owner may take it out while it is in the queue and none of it is on a plate. The server checks too. */
export const canWithdraw = (job: JobView) => job.state === "active" && job.counts.planned + job.counts.printing + job.counts.printed === 0;

/** Copies past waiting but not all printed: worth a progress bar. */
export const isMoving = (job: JobView) => job.state === "active" && job.counts.total > 0 && job.counts.printed < job.counts.total && job.counts.waiting < job.counts.total;

export const copiesOf = (job: JobView) => job.parts.reduce((n, p) => n + p.quantity, 0);

/** A part as the picture components want it. */
export const thumbOf = (part: PartView) => ({ id: part.id, title: part.modelName, pictureUrl: part.pictureUrl, colourHex: part.colourHex });

/** Runs of copies in the same place: "Copies 1–3, printed on P-243Y3". */
export type CopyRun = { from: number; to: number; copy: CopyView };

export function runsOf(copies: CopyView[]): CopyRun[] {
  const runs: CopyRun[] = [];
  copies.forEach((copy, i) => {
    const last = runs[runs.length - 1];
    if (last && last.copy.state === copy.state && last.copy.plate?.code === copy.plate?.code) last.to = i + 1;
    else runs.push({ from: i + 1, to: i + 1, copy });
  });
  return runs;
}

export const runLabel = ({ from, to }: CopyRun) => (from === to ? `Copy ${from}` : `Copies ${from}–${to}`);
