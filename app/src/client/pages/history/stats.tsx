import { useState } from "react";

import type { HistoryStats, HistoryStatsQuery } from "@shared/history";
import { formatGrams } from "@shared/format";
import { useHistoryStats } from "@client/lib/history";
import { Button } from "@client/ui/button";
import { PixelIcon } from "@client/ui/pixel/icons";
import { Skeleton, StatTile, Stats } from "@client/ui/surface";

import { HeatmapChart, MaterialsChart, PrintersChart, TimelineChart, hoursText, percentText } from "./charts";

const HIDDEN_KEY = "pp.history.stats-hidden";

/** Whether the stats are folded away, remembered on this browser. */
function useHidden() {
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(HIDDEN_KEY) === "1";
    } catch {
      return false;
    }
  });
  const toggle = () =>
    setHidden((h) => {
      try {
        localStorage.setItem(HIDDEN_KEY, h ? "0" : "1");
      } catch {
        /* private mode: it just will not be remembered */
      }
      return !h;
    });
  return [hidden, toggle] as const;
}

function Tiles({ s }: { s: HistoryStats }) {
  const running = s.counts.printing + s.counts.paused;
  const ended = s.counts.printed + s.counts.failed + s.counts.cancelled;
  const g = s.grams;
  const gramsHint = g.total === 0 ? "on prints that finished" : g.estimated >= g.total - 0.05 ? "slicer's estimate, finished prints" : g.estimated > 0 ? `${formatGrams(g.estimated)} of it estimated` : "used, on finished prints";
  return (
    <Stats className="sm:grid-cols-3 xl:grid-cols-5">
      <StatTile label="Prints" value={s.total} hint={running ? `${running} printing now` : "none printing now"} tone="flame" icon={<PixelIcon name="printer" size={18} />} />
      <StatTile label="Success rate" value={percentText(s.successRate)} hint={ended ? `printed, of ${ended} that ended` : "nothing has ended yet"} tone="done" icon={<PixelIcon name="check" size={18} />} />
      <StatTile label="Filament used" value={`${g.estimated > 0 && g.total > 0 ? "≈" : ""}${formatGrams(g.total)}`} hint={gramsHint} tone="plan" icon={<PixelIcon name="spool" size={18} />} />
      <StatTile label="Print time" value={hoursText(s.printHours)} hint="on prints that ended" tone="run" icon={<PixelIcon name="clock" size={18} />} />
      <StatTile
        label="Outside prints"
        value={s.total ? `${Math.round((s.outside / s.total) * 100)}%` : "—"}
        hint={`${s.outside} started on the printer`}
        icon={<PixelIcon name="external" size={18} />}
      />
    </Stats>
  );
}

function Loading() {
  return (
    <div className="flex flex-col gap-4" aria-busy aria-label="Loading the stats">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-[6.5rem]" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-[13rem] lg:col-span-2" />
        <Skeleton className="h-[13rem]" />
      </div>
    </div>
  );
}

/**
 * The numbers above the History table: five tiles and four charts over the
 * same filters as the table, so the dates and the printer picked change them
 * too. Folds away with "Hide stats"; shows nothing when there are no prints.
 */
export function HistoryStatsSection({ query }: { query: HistoryStatsQuery }) {
  const [hidden, toggle] = useHidden();
  // Folded away, it does not ask the server.
  const stats = useHistoryStats(query, !hidden);
  const s = stats.data;

  // No runs at all for these filters (or the stats failed: the table says why): nothing to show.
  if (stats.isPending ? false : !s || s.total === 0) return null;

  return (
    <section aria-label="Print stats" className="mb-6 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[1.05rem] font-bold">At a glance</h2>
        <Button size="s" kind="ghost" icon={hidden ? "eye" : "minus"} onClick={toggle} aria-expanded={!hidden}>
          {hidden ? "Show stats" : "Hide stats"}
        </Button>
      </div>
      {!hidden &&
        (!s ? (
          <Loading />
        ) : (
          <div className={`flex flex-col gap-4 transition-opacity ${stats.isPlaceholderData ? "opacity-60" : ""}`} aria-busy={stats.isFetching || undefined}>
            <Tiles s={s} />
            <div className="grid gap-4 lg:grid-cols-3">
              <TimelineChart timeline={s.timeline} />
              <MaterialsChart materials={s.materials} />
              <PrintersChart printers={s.printers} />
              <HeatmapChart heatmap={s.heatmap} zone={s.zone} />
            </div>
          </div>
        ))}
    </section>
  );
}
