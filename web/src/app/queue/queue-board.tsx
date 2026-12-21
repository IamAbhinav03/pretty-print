"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { RejectDialog } from "@/components/reject-dialog";
import { Avatar, Button, Chip, buttonClass } from "@/components/ui";
import { formatDuration, formatGrams, formatSize, relativeTime } from "@/lib/format";
import { materialById } from "@/lib/materials";

export type QueueRow = {
  id: number;
  ref: string;
  title: string;
  owner: string;
  quantity: number;
  material: string | null;
  colourName: string | null;
  colourHex: string | null;
  grams: number | null;
  seconds: number | null;
  size: { x: number; y: number; z: number } | null;
  purpose: string;
  createdAt: string;
};

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2);

/**
 * The waiting list. Tick several prints and take them to the plate together;
 * or send one back from here when the problem is obvious from the ticket.
 */
export function QueueBoard({ rows }: { rows: QueueRow[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [rejecting, setRejecting] = useState<QueueRow[] | null>(null);

  const picked = useMemo(() => rows.filter((r) => selected.has(r.id)), [rows, selected]);
  const totals = useMemo(
    () =>
      picked.reduce(
        (t, r) => ({
          grams: t.grams + (r.grams ?? 0) * r.quantity,
          seconds: t.seconds + (r.seconds ?? 0) * r.quantity,
          pieces: t.pieces + r.quantity,
        }),
        { grams: 0, seconds: 0, pieces: 0 },
      ),
    [picked],
  );

  const toggle = (id: number) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const allPicked = selected.size === rows.length;
  const inspectHref = `/queue/inspect?ids=${picked.map((r) => r.id).join(",")}`;

  return (
    <div className="pb-[96px]">
      <div className="mb-[12px] flex flex-wrap items-center justify-between gap-[10px]">
        <p className="m-0 text-[15px] text-ink-2">
          Oldest first. Tick the ones that can share a plate, then inspect them on the bed.
        </p>
        <Button variant="quiet" size="sm" onClick={() => setSelected(allPicked ? new Set() : new Set(rows.map((r) => r.id)))}>
          {allPicked ? "Clear all" : "Select all"}
        </Button>
      </div>

      <ul className="m-0 flex list-none flex-col gap-[12px] p-0">
        {rows.map((row) => {
          const on = selected.has(row.id);
          return (
            <li
              key={row.id}
              className={`flex flex-wrap items-stretch overflow-hidden rounded-card border-[3px] border-ink transition-[box-shadow,background-color] duration-150 ${
                on ? "bg-sun-wash shadow-stamp-lg" : "bg-porcelain shadow-stamp"
              }`}
            >
              <label className="flex flex-none cursor-pointer items-center border-r-[3px] border-ink bg-cream-2 px-[16px] hover:bg-sun">
                <input
                  id={`pick-${row.id}`}
                  type="checkbox"
                  checked={on}
                  onChange={() => toggle(row.id)}
                  aria-label={`Select ${row.ref} ${row.title}`}
                  className="h-[22px] w-[22px] cursor-pointer accent-cherry-dk"
                />
              </label>

              <label
                htmlFor={`pick-${row.id}`}
                className="block min-w-[240px] flex-1 cursor-pointer select-none px-[16px] py-[12px] text-ink"
              >
                <span className="flex flex-wrap items-baseline gap-x-[12px] gap-y-[2px]">
                  <span className="font-mono text-[12.5px] font-bold tracking-[0.08em] text-ink-3">{row.ref}</span>
                  <span className="font-display text-[19px] leading-tight">{row.title}</span>
                </span>
                <span className="mt-[8px] flex flex-wrap items-center gap-[6px]">
                  <Chip tone="porcelain">× {row.quantity}</Chip>
                  <Chip tone="porcelain">{materialById(row.material).label}</Chip>
                  <Chip tone="porcelain" dot={row.colourHex ?? undefined}>
                    {row.colourName ?? "Any colour"}
                  </Chip>
                  <Chip tone="porcelain">{formatGrams(row.grams == null ? null : row.grams * row.quantity)}</Chip>
                  <Chip tone="porcelain">{formatSize(row.size)}</Chip>
                </span>
                {row.purpose && (
                  <span className="mt-[8px] line-clamp-1 block text-[14px] text-ink-2">“{row.purpose}”</span>
                )}
              </label>

              <div className="flex flex-none flex-wrap items-center gap-[10px] px-[16px] py-[12px]">
                <span className="flex items-center gap-[8px] pr-[6px]">
                  <Avatar initials={initials(row.owner)} size={30} tone="chrome" />
                  <span className="text-[14px] leading-tight">
                    <span className="block font-bold">{row.owner}</span>
                    <span className="block font-mono text-[11.5px] uppercase tracking-[0.05em] text-ink-3">
                      {relativeTime(row.createdAt)}
                    </span>
                  </span>
                </span>
                <Link href={`/prints/${row.id}`} className={buttonClass({ variant: "ghost", size: "sm" })}>
                  Open
                </Link>
                <Button variant="quiet" size="sm" onClick={() => setRejecting([row])}>
                  Send back
                </Button>
              </div>
            </li>
          );
        })}
      </ul>

      {/* The order rail: appears once anything is ticked. */}
      <div
        aria-live="polite"
        className={`on-dark fixed inset-x-0 bottom-0 z-30 border-t-[3px] border-ink bg-ink text-cream transition-transform duration-200 ${
          picked.length ? "translate-y-0" : "translate-y-full"
        }`}
      >
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-x-[22px] gap-y-[10px] px-[24px] py-[14px]">
          <span className="font-display text-[22px]">
            {picked.length} {picked.length === 1 ? "print" : "prints"}
          </span>
          <span className="font-mono text-[13px] uppercase tracking-[0.06em] text-cream/80">
            {totals.pieces} pieces · {formatGrams(totals.grams)} · {formatDuration(totals.seconds)}
          </span>
          <span className="ml-auto flex flex-wrap gap-[10px]">
            <Button variant="quiet" size="sm" className="!text-cream hover:!bg-cream/10" onClick={() => setSelected(new Set())}>
              Clear
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setRejecting(picked)}>
              Send back
            </Button>
            <Link
              href={inspectHref}
              prefetch={false}
              aria-disabled={picked.length === 0}
              tabIndex={picked.length ? undefined : -1}
              className={buttonClass({ variant: "secondary", size: "md" })}
            >
              Inspect on a plate →
            </Link>
          </span>
        </div>
      </div>

      <RejectDialog
        open={rejecting != null}
        onClose={() => setRejecting(null)}
        jobs={rejecting ?? []}
        onRejected={() => {
          setSelected((s) => {
            const next = new Set(s);
            for (const r of rejecting ?? []) next.delete(r.id);
            return next;
          });
          router.refresh();
        }}
      />
    </div>
  );
}
