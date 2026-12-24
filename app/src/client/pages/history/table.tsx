import { Link } from "react-router";

import { formatGrams, relativeTime } from "@shared/format";
import type { RunFilament, RunView } from "@shared/history";
import { Badge, IdChip } from "@client/ui/badge";
import { Creature } from "@client/ui/creature";
import type { Column } from "@client/ui/data-table";
import { PixelIcon } from "@client/ui/pixel/icons";
import { PercentBar } from "@client/ui/progress";
import { Swatch } from "@client/ui/select";
import { Tip } from "@client/ui/tabs";

import { RUN_LABEL, progressLine, runLength } from "./words";

/* The columns of the History table. */

export const dateLine = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Creatures everywhere grow from the person's UID; the run may only carry their code. */
const seedOf = (p: RunView["people"][number]) => (p as { id?: string }).id ?? p.code;

export function People({ people }: { people: RunView["people"] }) {
  if (people.length === 0) return <span className="whitespace-nowrap text-faint">On the printer</span>;
  const shown = people.slice(0, 3);
  const names = people.map((p) => p.name).join(", ");
  return (
    <Tip text={names}>
      <span className="flex items-center whitespace-nowrap">
        <span className="sr-only">{names}</span>
        <span aria-hidden className="flex items-center">
          {shown.map((p, i) => (
            <span key={p.code} className={`grid place-items-center rounded-full bg-card ring-2 ring-card ${i > 0 ? "-ml-2" : ""}`} style={{ zIndex: shown.length - i }}>
              <Creature seed={seedOf(p)} size={24} still />
            </span>
          ))}
          {people.length > 3 && <span className="tnum ml-1 text-[0.8rem] text-quiet">+{people.length - 3}</span>}
        </span>
        {people.length === 1 && (
          <span aria-hidden className="ml-2 max-w-[7rem] truncate">
            {people[0]!.name}
          </span>
        )}
      </span>
    </Tip>
  );
}

export function SentBy({ run }: { run: RunView }) {
  if (!run.sentBy) return <span className="whitespace-nowrap text-faint">{run.source === "printer" ? "On the printer" : "—"}</span>;
  return (
    <span className="flex items-center gap-2 whitespace-nowrap">
      <span aria-hidden className="grid place-items-center rounded-full bg-card">
        <Creature seed={run.sentBy.id} size={24} still />
      </span>
      <span className="max-w-[7rem] truncate">{run.sentBy.name}</span>
    </span>
  );
}

export function Filaments({ filaments }: { filaments: RunFilament[] }) {
  const known = filaments.filter((f) => f.type || f.colourHex);
  if (known.length === 0) return <span className="text-faint">—</span>;
  return (
    <span className="flex flex-col items-start gap-0.5">
      {known.map((f, i) => (
        <span key={i} className="inline-flex items-center gap-1.5 whitespace-nowrap text-[0.88rem]">
          <Swatch hex={f.colourHex} size={12} />
          <span className="font-semibold">{f.type ?? "—"}</span>
        </span>
      ))}
    </span>
  );
}

export function Grams({ run }: { run: RunView }) {
  if (run.gramsUsed != null) return <span>{formatGrams(run.gramsUsed)}</span>;
  if (run.gramsEstimated != null) return <span className="text-faint" title="What the slicer expected">~{formatGrams(run.gramsEstimated)}</span>;
  return <span className="text-faint">—</span>;
}

export function When({ iso }: { iso: string | null }) {
  if (!iso) return <span className="text-faint">—</span>;
  return (
    <span className="whitespace-nowrap text-quiet" title={dateLine(iso)}>
      {relativeTime(iso)}
    </span>
  );
}

/** A red warning when the printer reported a problem during the run (an AI pause, filament run out…); its words on hover. */
export function RunAlertsMark({ run }: { run: RunView }) {
  const words = (run.alerts ?? []).map((a) => a.words).filter((w) => w !== run.error);
  if (!words.length) return null;
  return (
    <Tip text={words.join("\n")}>
      <span className="mt-0.5 inline-flex text-fail-deep" aria-label={`The printer reported: ${words.join(" ")}`}>
        <PixelIcon name="warning" size={16} />
      </span>
    </Tip>
  );
}

export function RunStatus({ run }: { run: RunView }) {
  if (run.status === "printing" || run.status === "paused") {
    const paused = run.status === "paused";
    const line = progressLine(run);
    return (
      <span className="flex w-[9.5rem] flex-col gap-1">
        <span className="flex items-center gap-2">
          <PercentBar percent={run.percent ?? 0} tone={paused ? "paused" : "run"} className="flex-1" />
          <span className="tnum font-mono text-[0.8rem] font-semibold">{Math.round(run.percent ?? 0)}%</span>
        </span>
        <span className="text-[0.78rem] text-quiet">
          {paused ? <span className="font-semibold text-plan-deep">Paused</span> : null}
          {paused && line ? " · " : null}
          {line}
        </span>
      </span>
    );
  }
  if (run.status === "printed") return <Badge tone="done" size="s">{RUN_LABEL.printed}</Badge>;
  if (run.status === "cancelled") return <Badge tone="off" size="s" icon="x">{RUN_LABEL.cancelled}</Badge>;
  const tag = <Badge tone="fail" size="s">{RUN_LABEL.failed}</Badge>;
  return run.error ? (
    <Tip text={run.error}>
      <span className="inline-flex">{tag}</span>
    </Tip>
  ) : (
    tag
  );
}

export function historyColumns(now: number): Column<RunView>[] {
  return [
    {
      key: "print",
      header: "Print",
      cell: (r) => (
        <span className="flex min-w-[9rem] max-w-[16rem] flex-col items-start gap-0.5">
          <span className="line-clamp-2 font-semibold leading-snug">{r.name}</span>
          {r.plateCode ? (
            <IdChip code={r.plateCode} />
          ) : r.file && r.file !== r.name ? (
            <span className="max-w-full truncate font-mono text-[0.78rem] text-quiet" title={r.file}>
              {r.file}
            </span>
          ) : null}
        </span>
      ),
    },
    { key: "who", header: "Who", cell: (r) => <People people={r.people} /> },
    { key: "sent", header: "Sent by", cell: (r) => <SentBy run={r} /> },
    {
      key: "printer",
      header: "Printer",
      cell: (r) => (
        <Link to={`/printers/${encodeURIComponent(r.printer.code)}`} onClick={(e) => e.stopPropagation()} className="whitespace-nowrap text-link hover:underline">
          {r.printer.name}
        </Link>
      ),
    },
    { key: "filament", header: "Filament", cell: (r) => <Filaments filaments={r.filaments} /> },
    { key: "grams", header: "Grams", align: "right", cell: (r) => <span className="tnum whitespace-nowrap font-mono text-[0.84rem]"><Grams run={r} /></span> },
    { key: "started", header: "Started", wide: true, cell: (r) => <When iso={r.startedAt} /> },
    {
      key: "ended",
      header: "Ended",
      cell: (r) => (
        <span className="flex flex-col">
          <When iso={r.endedAt} />
          {runLength(r, now) && <span className="tnum whitespace-nowrap text-[0.78rem] text-faint">{runLength(r, now)}</span>}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => (
        <span className="flex items-start gap-2">
          <RunStatus run={r} />
          <RunAlertsMark run={r} />
        </span>
      ),
    },
  ];
}
