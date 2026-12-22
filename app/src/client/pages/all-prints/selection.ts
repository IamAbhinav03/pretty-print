import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { JobView, PartView } from "@shared/api";
import type { Checked } from "@client/ui/checkbox";

import { bulkPicks, canPlate, platePicks } from "./rules";

/*
 * Picked parts, by part code. Picks stay while you page, search and filter,
 * so a plate can gather parts from anywhere in the list. Any part of a print
 * in the queue or done can be picked: its waiting copies go on the plate, or
 * with none waiting, one extra copy (a reprint).
 */

export type Picked = { code: string; jobCode: string; jobTitle: string; owner: string };

const pickOf = (job: JobView, part: PartView): Picked => ({ code: part.code, jobCode: job.code, jobTitle: job.title, owner: job.owner.name });

export function useSelection(rows: JobView[]) {
  const [picked, setPicked] = useState<ReadonlyMap<string, Picked>>(new Map());
  const anchor = useRef<string | null>(null);

  // Fresh data may say a picked part has gone on a plate, or its job was rejected or cancelled.
  useEffect(() => {
    setPicked((prev) => {
      if (prev.size === 0) return prev;
      let next: Map<string, Picked> | null = null;
      for (const job of rows)
        for (const part of job.parts)
          if (prev.has(part.code) && !canPlate(job, part)) {
            next ??= new Map(prev);
            next.delete(part.code);
          }
      return next ?? prev;
    });
  }, [rows]);

  const setParts = useCallback((list: Array<[JobView, PartView]>, on: boolean) => {
    setPicked((prev) => {
      const next = new Map(prev);
      for (const [job, part] of list) {
        if (on && canPlate(job, part)) next.set(part.code, pickOf(job, part));
        else next.delete(part.code);
      }
      return next;
    });
  }, []);

  const everyPart = (job: JobView): Array<[JobView, PartView]> => job.parts.filter((p) => canPlate(job, p)).map((p) => [job, p]);

  const jobChecked = (job: JobView): Checked => {
    if (!job.parts.some((p) => picked.has(p.code))) return false;
    return platePicks(job).every((p) => picked.has(p.code)) ? true : "some";
  };

  /** Tick a job: its waiting parts (or all of them). Untick: all of them. Shift-tick: every job between the last one ticked and this one. */
  const toggleJob = (job: JobView, on: boolean, shift: boolean) => {
    const from = shift && anchor.current ? rows.findIndex((r) => r.code === anchor.current) : -1;
    const to = rows.findIndex((r) => r.code === job.code);
    const run = from >= 0 && to >= 0 ? rows.slice(Math.min(from, to), Math.max(from, to) + 1) : [job];
    setParts(on ? bulkPicks(run) : run.flatMap(everyPart), on);
    anchor.current = job.code;
  };

  const togglePart = (job: JobView, part: PartView, on: boolean) => setParts([[job, part]], on);

  const pagePickable = bulkPicks(rows);
  const pageOn = pagePickable.filter(([, p]) => picked.has(p.code)).length;
  const all: Checked = pageOn === 0 ? false : pageOn === pagePickable.length ? true : "some";
  const onAll = (on: boolean) => setParts(pagePickable, on);

  const clear = useCallback(() => setPicked(new Map()), []);
  const drop = useCallback(
    (jobCodes: string[]) =>
      setPicked((prev) => {
        const next = new Map(prev);
        for (const [code, p] of prev) if (jobCodes.includes(p.jobCode)) next.delete(code);
        return next;
      }),
    [],
  );

  const jobs = useMemo(() => {
    const byJob = new Map<string, { code: string; title: string; owner: string; parts: string[] }>();
    for (const p of picked.values()) {
      const j = byJob.get(p.jobCode) ?? { code: p.jobCode, title: p.jobTitle, owner: p.owner, parts: [] };
      j.parts.push(p.code);
      byJob.set(p.jobCode, j);
    }
    return [...byJob.values()];
  }, [picked]);

  return {
    picked,
    count: picked.size,
    jobs,
    has: (code: string) => picked.has(code),
    jobChecked,
    toggleJob,
    togglePart,
    all,
    onAll,
    allDisabled: pagePickable.length === 0,
    clear,
    drop,
  };
}

export type Selection = ReturnType<typeof useSelection>;
