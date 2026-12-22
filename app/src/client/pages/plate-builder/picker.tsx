import { useMemo, useState } from "react";

import { useJobs } from "@client/lib/api";
import { Button } from "@client/ui/button";
import { Checkbox } from "@client/ui/checkbox";
import { NumberField, SearchField } from "@client/ui/fields";
import { Dialog } from "@client/ui/overlay";
import { FilamentChip, PartThumb, type Thumbable } from "@client/ui/part-thumb";
import { EmptyState } from "@client/ui/scene";
import { Skeleton } from "@client/ui/surface";
import type { PartView } from "@shared/api";

/** A part the plate could take more of, and which copy numbers are free. */
export type Offer = { part: PartView; jobTitle: string; free: number[] };
export type Pick = { part: PartView; jobTitle: string; numbers: number[] };

type Props = {
  open: boolean;
  onClose: () => void;
  material: string;
  colourName: string;
  colourHex: string;
  /** Parts the builder already knows, with copies it could put back (removed ones). */
  known: Offer[];
  /** Copy numbers of a part already on any tab. */
  onBuilder: (partId: string) => ReadonlySet<number>;
  onAdd: (picks: Pick[]) => void;
  thumbOf: (part: PartView) => Thumbable;
  draw?: (thumb: Thumbable) => void;
};

/** Waiting parts in this plate's filament, to put on it. */
export function Picker(props: Props) {
  const { open, onClose, material, colourName, colourHex } = props;
  return (
    <Dialog open={open} onClose={onClose} title="Add parts" wide>
      <p className="mb-4 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[0.92rem] text-quiet">
        Waiting parts in <FilamentChip material={material} colourName={colourName} colourHex={colourHex} className="text-text" /> only: a plate prints in one filament.
      </p>
      <Offers {...props} />
    </Dialog>
  );
}

function Offers({ material, colourName, known, onBuilder, onAdd, onClose, thumbOf, draw }: Props) {
  const [q, setQ] = useState("");
  const jobs = useJobs({ scope: "all", status: "in_review", material, colour: colourName, q: q.trim() || undefined });
  const [want, setWant] = useState<Record<string, number>>({});

  const offers = useMemo(() => {
    const out = new Map<string, Offer>();
    for (const o of known) if (o.free.length) out.set(o.part.id, o);
    for (const job of jobs.data?.items ?? []) {
      if (job.state !== "active") continue;
      for (const part of job.parts) {
        if (part.material !== material || part.colourName !== colourName || out.has(part.id)) continue;
        const taken = onBuilder(part.id);
        const free = part.copies.flatMap((c, i) => (c.state === "waiting" && !taken.has(i + 1) ? [i + 1] : []));
        if (free.length) out.set(part.id, { part, jobTitle: job.title, free });
      }
    }
    const words = q.trim().toLowerCase();
    return [...out.values()].filter((o) => !words || `${o.part.code} ${o.part.modelName} ${o.jobTitle}`.toLowerCase().includes(words));
  }, [known, jobs.data, material, colourName, onBuilder, q]);

  const chosen = offers.filter((o) => want[o.part.id]);
  const copies = chosen.reduce((sum, o) => sum + want[o.part.id]!, 0);

  return (
    <>
      <SearchField value={q} onChange={setQ} placeholder="Search by part, file or print" className="mb-3" />
      <div className="px max-h-[min(26rem,55dvh)] overflow-y-auto bg-card">
        {jobs.isPending && !known.length ? (
          <div className="flex flex-col gap-2 p-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : jobs.isError && !offers.length ? (
          <EmptyState art="error" size="s" title="Could not load the waiting parts" action={<Button onClick={() => void jobs.refetch()}>Try again</Button>}>
            {jobs.error.message}
          </EmptyState>
        ) : offers.length === 0 ? (
          <EmptyState art={q ? "no-results" : "queue-empty"} size="s" title={q ? "No parts match" : "Nothing else is waiting"}>
            {q ? "Try another word." : `No other ${material} · ${colourName} parts have copies waiting.`}
          </EmptyState>
        ) : (
          <ul className="m-0 list-none p-0">
            {offers.map((o) => {
              const count = want[o.part.id] ?? 0;
              return (
                <li key={o.part.id} className={`flex items-center gap-3 border-b border-rule px-3 py-2 last:border-b-0 ${count ? "bg-link-wash/60" : ""}`}>
                  <Checkbox
                    checked={count > 0}
                    label={`Add ${o.part.modelName}`}
                    onChange={(on) => setWant((w) => ({ ...w, [o.part.id]: on ? o.free.length : 0 }))}
                  />
                  <PartThumb part={thumbOf(o.part)} size={40} draw={draw} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[0.9rem] font-semibold">{o.part.modelName}</div>
                    <div className="truncate text-[0.8rem] text-quiet">
                      <span className="font-mono">{o.part.code}</span> · {o.jobTitle}
                    </div>
                  </div>
                  <div className="flex w-[7.5rem] flex-none items-center justify-end text-[0.8rem] text-quiet">
                    {count > 0 ? (
                      <NumberField compact label={`Copies of ${o.part.modelName}`} hideLabel value={count} min={1} max={o.free.length} onChange={(n) => setWant((w) => ({ ...w, [o.part.id]: n }))} />
                    ) : (
                      <span className="tnum">{o.free.length === 1 ? "1 copy waiting" : `${o.free.length} copies waiting`}</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-end gap-2.5">
        <span className="mr-auto text-[0.88rem] text-quiet">{copies ? `${copies} ${copies === 1 ? "copy" : "copies"} from ${chosen.length} ${chosen.length === 1 ? "part" : "parts"}` : "Tick the parts to add"}</span>
        <Button kind="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button
          icon="plus"
          disabled={!copies}
          onClick={() => {
            onAdd(chosen.map((o) => ({ part: o.part, jobTitle: o.jobTitle, numbers: o.free.slice(0, want[o.part.id]) })));
            setWant({});
            onClose();
          }}
        >
          Add to plate
        </Button>
      </div>
    </>
  );
}
