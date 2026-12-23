/**
 * The print history (admins): a page of runs, and one run in full. Keys sit
 * under "history", the live-update topic the server announces when a run
 * starts, moves or ends, so the list (and its progress bars) refetch on their own.
 */
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import type { HistoryPage, HistoryQuery, HistoryStats, HistoryStatsQuery, RunDetail } from "@shared/history";

import { request } from "./api";

export const historyKeys = {
  all: ["history"] as const,
  list: (query: HistoryQuery) => ["history", "list", query] as const,
  run: (id: string) => ["history", "one", id] as const,
  stats: (query: HistoryStatsQuery) => ["history", "stats", query] as const,
};

/** "?a=1&b=x" from the values that are set, or "". */
function search(query: HistoryQuery | HistoryStatsQuery) {
  const out = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value !== undefined && value !== null && value !== "") out.set(key, String(value));
  const text = out.toString();
  return text ? `?${text}` : "";
}

/** A page of runs, newest first. Keeps the last page on screen while the next loads. */
export const useHistory = (query: HistoryQuery) =>
  useQuery({
    queryKey: historyKeys.list(query),
    queryFn: ({ signal }) => request<HistoryPage>(`/history${search(query)}`, { signal }),
    placeholderData: keepPreviousData,
  });

/** One run with everything its printer reported. */
export const useRun = (id: string | null | undefined) =>
  useQuery({
    queryKey: historyKeys.run(id ?? ""),
    queryFn: ({ signal }) => request<RunDetail>(`/history/${encodeURIComponent(id!)}`, { signal }),
    enabled: Boolean(id),
  });

/** The tiles and charts over the same filters as the list (no page). Keeps the last numbers while new ones load. */
export const useHistoryStats = (query: HistoryStatsQuery, enabled = true) =>
  useQuery({
    queryKey: historyKeys.stats(query),
    queryFn: ({ signal }) => request<HistoryStats>(`/history/stats${search(query)}`, { signal }),
    placeholderData: keepPreviousData,
    enabled,
  });
