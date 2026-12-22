import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router";

import type { JobSort } from "@shared/api";
import { colourOf, filamentById } from "@shared/filaments";
import { JOB_FILTERS, type JobFilter } from "@shared/progress";

/*
 * What the table shows lives in the address bar, so reload and Back keep it:
 * ?status=done&q=gear&material=PLA&colour=Black&sort=newest&page=2&job=J-7K3QX
 * Defaults are left out.
 */

export const DEFAULT_FILTER: JobFilter = "in_review";
export const DEFAULT_SORT: JobSort = "oldest";
export const SORTS: Array<{ value: JobSort; label: string }> = [
  { value: "oldest", label: "Oldest first" },
  { value: "newest", label: "Newest first" },
  { value: "title", label: "Name, A to Z" },
  { value: "owner", label: "Owner, A to Z" },
  { value: "status", label: "Status" },
];

export type ListParams = {
  filter: JobFilter;
  q: string;
  page: number;
  sort: JobSort;
  material: string | null;
  colour: string | null;
  /** The job whose drawer is open. */
  job: string | null;
};

type Patch = Partial<ListParams>;

function read(sp: URLSearchParams): ListParams {
  const status = sp.get("status");
  const sort = sp.get("sort");
  const material = filamentById(sp.get("material"))?.id ?? null;
  const colour = material ? (colourOf(material, sp.get("colour"))?.name ?? null) : null;
  const page = Math.max(1, Math.floor(Number(sp.get("page")) || 1));
  return {
    filter: JOB_FILTERS.includes(status as JobFilter) ? (status as JobFilter) : DEFAULT_FILTER,
    q: sp.get("q") ?? "",
    page,
    sort: SORTS.some((s) => s.value === sort) ? (sort as JobSort) : DEFAULT_SORT,
    material,
    colour,
    job: sp.get("job"),
  };
}

function write(p: ListParams): URLSearchParams {
  const out = new URLSearchParams();
  if (p.filter !== DEFAULT_FILTER) out.set("status", p.filter);
  if (p.q.trim()) out.set("q", p.q.trim());
  if (p.material) out.set("material", p.material);
  if (p.material && p.colour) out.set("colour", p.colour);
  if (p.sort !== DEFAULT_SORT) out.set("sort", p.sort);
  if (p.page > 1) out.set("page", String(p.page));
  if (p.job) out.set("job", p.job);
  return out;
}

/** Changing what is listed starts again at page 1. */
const RESETS_PAGE: Array<keyof ListParams> = ["filter", "q", "material", "colour", "sort"];

export function useListParams() {
  const [sp, setSp] = useSearchParams();
  const params = useMemo(() => read(sp), [sp]);

  const set = useCallback(
    (patch: Patch, { replace = false }: { replace?: boolean } = {}) =>
      setSp(
        (prev) => {
          const now = read(prev);
          const next = { ...now, ...patch };
          if (patch.material !== undefined && patch.material !== now.material && patch.colour === undefined) next.colour = null;
          if (RESETS_PAGE.some((k) => k in patch && patch[k] !== now[k]) && patch.page === undefined) next.page = 1;
          return write(next);
        },
        { replace },
      ),
    [setSp],
  );

  const filtered = Boolean(params.q.trim() || params.material || params.colour);
  return { params, set, filtered };
}

/** The search box: types freely, tells the address bar a moment after typing stops. */
export function useSearchText(q: string, onSettle: (q: string) => void, wait = 280) {
  const [text, setText] = useState(q);
  const written = useRef(q);
  // Back, or "Clear filters": the address bar changed under us.
  useEffect(() => {
    if (q !== written.current) {
      written.current = q;
      setText(q);
    }
  }, [q]);
  useEffect(() => {
    if (text.trim() === written.current.trim()) return;
    const t = setTimeout(() => {
      written.current = text.trim();
      onSettle(text.trim());
    }, wait);
    return () => clearTimeout(t);
    // onSettle is a fresh function each render; the text is what matters.
  }, [text, wait]);
  return [text, setText] as const;
}
