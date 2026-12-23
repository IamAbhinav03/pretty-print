import { Suspense, lazy, type ReactNode } from "react";
import { Link } from "react-router";

import { useSlicing } from "@client/lib/api";
import { Button } from "@client/ui/button";
import { PixelIcon, type IconName } from "@client/ui/pixel/icons";
import { EmptyState } from "@client/ui/scene";
import { TONE_CLASS, type Tone } from "@client/ui/status";
import type { PlateDetail } from "@shared/api";

import { minutesLeft, plainSliceError } from "../plate/words";
import { SlicingCard } from "../sliced/slicing-card";

import { usePlateColour } from "../plate/plate-colour";

const SlicedView = lazy(() => import("@client/ui/sliced-view"));

/**
 * The plate as the slicer made it, in the editor's place: its critter at
 * work while it slices, then the preview to look through layer by layer.
 * `onEdit` goes back to editing (null once the plate can't be changed).
 */
export function SlicedPane({ plate, onEdit }: { plate: PlateDetail | undefined; onEdit: (() => void) | null }) {
  const slicing = useSlicing(plate?.code, plate?.status === "slicing");
  const colour = usePlateColour(plate);

  if (!plate) {
    return (
      <Middle>
        <EmptyState art="loading" title="Getting the plate" size="s" />
      </Middle>
    );
  }
  if (plate.status === "slicing") {
    return (
      <Middle>
        <div className="px w-[min(30rem,100%)] bg-card p-5">
          <SlicingCard code={plate.code} seed={plate.id} slicing={slicing.data} compact />
        </div>
      </Middle>
    );
  }
  if (plate.status === "failed" && !plate.hasFile) {
    return (
      <Middle>
        <EmptyState
          art="error"
          size="s"
          title="It could not be sliced"
          action={
            onEdit && (
              <Button icon="pencil" onClick={onEdit}>
                Back to editing
              </Button>
            )
          }
        >
          {plainSliceError(plate.error, plate.errorDetail)}
        </EmptyState>
      </Middle>
    );
  }
  if (!plate.hasFile) {
    return (
      <Middle>
        <EmptyState art="no-results" size="s" title="Not sliced yet">
          {plate.status === "cancelled" ? "It was taken apart." : "Slice it to see its layers here."}
        </EmptyState>
      </Middle>
    );
  }
  return (
    <Suspense
      fallback={
        <Middle>
          <EmptyState art="loading" title="Opening the preview" size="s" />
        </Middle>
      }
    >
      <div className="squared absolute inset-0">
        <SlicedView
          code={plate.code}
          fileKey={`${plate.revision}:${plate.slicedAt ?? ""}`}
          bed={plate.printer.bed}
          colourHex={colour ?? plate.colourHex}
          filament={`${plate.filament}, ${plate.colourName}`}
          seconds={plate.seconds}
          grams={plate.grams}
          compact
        />
      </div>
    </Suspense>
  );
}

function Middle({ children }: { children: ReactNode }) {
  return <div className="squared absolute inset-0 grid place-items-center overflow-auto p-4">{children}</div>;
}

type News = { icon: IconName; tone: Tone; text: ReactNode; link?: boolean };

/**
 * What a saved plate is up to past slicing, in words: off to the printer
 * once it is sliced, sending, printing, why it was not sent, or that the
 * plate here has changed since its slice. Null when there is nothing to say.
 */
export function newsOf(plate: PlateDetail | undefined, changed: boolean): News | null {
  if (!plate) return null;
  const name = plate.printer.name;
  switch (plate.status) {
    case "sending":
      return { icon: "send", tone: "run", text: `Sending it to the ${name}. It starts by itself once the file is there.`, link: true };
    case "printing": {
      const percent = plate.progress?.percent;
      const left = minutesLeft(plate.progress?.remainingMinutes);
      return { icon: "printer", tone: "run", text: `Printing on the ${name}${percent != null ? `: ${Math.round(percent)}%` : ""}${left ? `, ${left.toLowerCase()}` : ""}.`, link: true };
    }
    case "printed":
      return { icon: "check", tone: "done", text: "Printed.", link: true };
    case "cancelled":
      return { icon: "x", tone: "off", text: "It was taken apart, so it can't be changed or sent from here.", link: true };
  }
  if (plate.sendQueued) return { icon: "send", tone: "plan", text: plate.status === "ready" ? `Sliced. Sending it to the ${name} now.` : `Goes to the ${name} as soon as it is sliced.` };
  if (plate.status === "ready" && plate.sendError) return { icon: "warning", tone: "back", text: <>Sliced, but not sent: {plate.sendError}</> };
  if (changed && plate.hasFile) return { icon: "info", tone: "wait", text: "You have changed the plate since it was sliced. Slice it again to see the changes." };
  return null;
}

/** That news, as a strip across the top of the plate. */
export function PlateNews({ plate, news }: { plate: PlateDetail; news: News }) {
  const t = TONE_CLASS[news.tone];
  return (
    <p role="status" className={`flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-rule px-3 py-2 text-[0.86rem] font-medium ${t.wash} ${t.text}`}>
      <PixelIcon name={news.icon} size={14} className="flex-none" />
      <span className="min-w-0 flex-1">{news.text}</span>
      {news.link && (
        <Link to={`/plates/${plate.code}`} className="inline-flex items-center gap-1 font-semibold text-link no-underline hover:underline">
          Open its page
          <PixelIcon name="right" size={12} />
        </Link>
      )}
    </p>
  );
}
