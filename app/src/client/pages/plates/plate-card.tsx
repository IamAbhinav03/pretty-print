import { Link } from "react-router";

import { Splat } from "@client/components/doodles";
import { PaperCard } from "@client/components/paper-card";
import { PlateSticker } from "@client/components/status-sticker";
import { useNotes } from "@client/components/toast";
import { usePlateStatus } from "@client/lib/data";
import { panelFor } from "@client/lib/panel";
import type { PlateView } from "@shared/api";
import { formatDuration, formatGrams } from "@shared/format";
import type { SettablePlateStatus } from "@shared/status";

import { PlatePicture } from "./plate-picture";

/** What the note says once a plate is changed by hand. */
export function saidOf(plate: PlateView, status: SettablePlateStatus) {
  switch (status) {
    case "cancelled":
      return `${plate.ref} is taken apart. Its prints are back in the queue.`;
    case "printed":
      return `${plate.ref} is done.`;
    case "printing":
      return `${plate.ref} is printing.`;
    case "ready":
      return `${plate.ref} is ready to print.`;
    case "failed":
      return `${plate.ref} is marked as failed.`;
  }
}

/** One more than this and the rest are counted, so cards stay about the same height. */
const NAMED = 3;

/** One plate: what is on it, what it prints in, and where it is up to. */
export function PlateCard({ plate, index }: { plate: PlateView; index: number }) {
  const change = usePlateStatus();
  const { say, oops } = useNotes();
  const page = `/plates/${plate.id}`;
  const named = plate.items.length > NAMED + 1 ? plate.items.slice(0, NAMED) : plate.items;
  const rest = plate.items.length - named.length;
  return (
    <PaperCard
      seed={`plate-${plate.id}`}
      index={index}
      panel={panelFor(plate.colourHex)}
      picture={
        <Link to={page} tabIndex={-1} aria-hidden className="absolute inset-0 pb-1">
          <PlatePicture plate={plate} />
        </Link>
      }
      sticker={
        <PlateSticker
          status={plate.status}
          seed={plate.ref}
          canBeReady={plate.hasFile}
          busy={change.isPending}
          onChange={(status) =>
            // A promise, not mutate's callbacks: those are dropped once a plate taken apart leaves the list.
            void change.mutateAsync({ id: plate.id, status }).then(() => say(saidOf(plate, status)), oops)
          }
        />
      }
      className="flex flex-col gap-5 @2xl:min-h-[340px] @2xl:px-9 @2xl:!py-8"
    >
      <Link to={page} className="group text-ink no-underline">
        <h2 className="code text-[1rem] text-pencil">{plate.ref}</h2>
        <ul className="m-0 mt-1.5 flex list-none flex-col gap-1.5 p-0">
          {named.map((item) => (
            <li key={item.jobId} className="flex min-w-0 items-baseline justify-between gap-4 text-[1.4rem] font-extrabold leading-tight tracking-[-0.01em] @4xl:text-[2.5rem]">
              <span className="line-clamp-2 min-w-0 decoration-pink decoration-[3px] underline-offset-4 [overflow-wrap:anywhere] group-hover:underline">{item.title}</span>
              {item.copies > 1 && <span className="shout flex-none text-[1.15em] @4xl:text-[1.7em]">×{item.copies}</span>}
            </li>
          ))}
          {rest > 0 && <li className="text-pencil">and {rest} more</li>}
        </ul>
      </Link>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-5 gap-y-1 border-0 border-t-2 border-dashed border-ink/20 pt-4">
        <p className="flex items-center gap-2.5 font-bold">
          <Splat colour={plate.colourHex} />
          {plate.colourName} {plate.filament} on the {plate.printer.name}
        </p>
        {plate.grams != null && plate.seconds != null && (
          <p className="code text-pencil">
            {formatGrams(plate.grams)}, {formatDuration(plate.seconds)}
          </p>
        )}
      </div>
    </PaperCard>
  );
}
