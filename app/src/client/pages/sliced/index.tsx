import { useQueries } from "@tanstack/react-query";
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";

import { RequestError, keys, request, useSlicing } from "@client/lib/api";
import { PlateBadge } from "@client/ui/badge";
import { ButtonLink } from "@client/ui/button";
import { cheerBuddy, sadBuddy } from "@client/ui/creature";
import { FilamentChip } from "@client/ui/part-thumb";
import { PixelIcon } from "@client/ui/pixel/icons";
import { EmptyState } from "@client/ui/scene/empty-state";
import { Page } from "@client/ui/shell";
import { PLATE_LABEL, PLATE_TONE, TONE_CLASS } from "@client/ui/status";
import { Card } from "@client/ui/surface";
import { Tabs } from "@client/ui/tabs";
import { useToast } from "@client/ui/toast";
import type { PlateDetail } from "@shared/api";
import { formatDuration, formatGrams } from "@shared/format";

import { objects, plainSliceError } from "../plate/words";
import { SlicingCard } from "./slicing-card";

const SlicedView = lazy(() => import("@client/ui/sliced-view"));

/*
 * Where the plate builder goes after Slice (or Save): one tab per plate.
 * While a plate slices, its tab shows its critter and a bar; once it is
 * done, the sliced preview takes its place, to turn round and look through
 * layer by layer before it is sent.
 *
 *   /plates/sliced?plates=P-AAAAA,P-BBBBB
 */
export default function SlicedPage() {
  const [params] = useSearchParams();
  const codes = useMemo(
    () => [...new Set((params.get("plates") ?? "").split(",").map((s) => s.trim().toUpperCase()).filter((s) => /^P-[0-9A-Z]{4,}$/.test(s)))].slice(0, 12),
    [params],
  );
  if (codes.length === 0) {
    return (
      <Page title="Sliced plates" kicker={back} scene="plates">
        <Card className="p-6">
          <EmptyState
            art="no-results"
            title="No plates to show"
            action={
              <ButtonLink to="/plates" icon="plate">
                See all plates
              </ButtonLink>
            }
          >
            Make a plate from All prints, then press Slice. It shows here while it slices.
          </EmptyState>
        </Card>
      </Page>
    );
  }
  return <Results key={codes.join()} codes={codes} />;
}

const back = (
  <Link to="/plates" className="inline-flex items-center gap-1 text-quiet no-underline hover:text-text">
    <PixelIcon name="left" size={12} />
    Plates
  </Link>
);

function Results({ codes }: { codes: string[] }) {
  const queries = useQueries({
    queries: codes.map((code) => ({ queryKey: keys.plate(code), queryFn: () => request<PlateDetail>(`/plates/${encodeURIComponent(code)}`) })),
  });
  const [tab, setTab] = useState(codes[0]!);
  const plates = queries.map((q) => q.data);
  useCheerOnFinish(plates);

  const known = plates.filter(Boolean) as PlateDetail[];
  const slicing = known.some((p) => p.status === "slicing");
  const failed = known.length > 0 && known.every((p) => p.status === "failed" && !p.hasFile);
  const many = codes.length > 1;
  const title = slicing ? (many ? "Slicing your plates" : "Slicing your plate") : failed ? "Slicing failed" : known.length < codes.length ? "Sliced plates" : "Sliced";
  const at = codes.indexOf(tab);
  const query = queries[at]!;

  return (
    <Page
      title={title}
      kicker={back}
      scene="plates"
      lead={
        slicing
          ? `${many ? "Each plate is sliced in turn." : "This takes a moment."} The preview shows up here when it is done, so you can check it layer by layer.`
          : "Turn it round, zoom in, and drag through the layers on the right to check it before it prints."
      }
    >
      {many && (
        <div className="mb-4 max-w-full overflow-x-auto pb-1">
          <Tabs
            label="Plates"
            value={tab}
            onChange={setTab}
            items={codes.map((code, i) => ({ value: code, label: <TabLabel code={code} plate={plates[i]} /> }))}
          />
        </div>
      )}
      {query.data ? (
        <Result key={tab} plate={query.data} />
      ) : query.error ? (
        <Card className="p-6">
          <EmptyState art="error" title={query.error instanceof RequestError && query.error.status === 404 ? `There is no plate ${tab}` : `Could not get ${tab}`}>
            {query.error.message}
          </EmptyState>
        </Card>
      ) : (
        <Card className="grid h-[clamp(320px,60vh,640px)] place-items-center">
          <EmptyState art="loading" title="Getting the plate" size="s" />
        </Card>
      )}
    </Page>
  );
}

/** The code, and where it is up to in words: "42%", "Ready", "Failed". */
function TabLabel({ code, plate }: { code: string; plate: PlateDetail | undefined }) {
  const slicing = useSlicing(code, plate?.status === "slicing");
  const tone = plate ? TONE_CLASS[PLATE_TONE[plate.status]] : null;
  const word = !plate
    ? "…"
    : plate.status === "slicing"
      ? slicing.data?.state === "slicing"
        ? `${Math.round(slicing.data.percent ?? 0)}%`
        : "Waiting"
      : plate.status === "failed" && !plate.hasFile
        ? "Failed"
        : plate.hasFile
          ? "Sliced"
          : PLATE_LABEL[plate.status];
  return (
    <span className="inline-flex items-center gap-2">
      <span className="font-mono text-[0.84rem]">{code}</span>
      <span className={`inline-flex items-center gap-1 text-[0.76rem] font-semibold ${tone?.text ?? "text-quiet"}`}>
        {tone && <span aria-hidden className={`size-[7px] rounded-full ${tone.dot}`} />}
        <span className="tnum">{word}</span>
      </span>
    </span>
  );
}

/** The buddy cheers when a plate finishes slicing on this page, and is sad if one fails. */
function useCheerOnFinish(plates: Array<PlateDetail | undefined>) {
  const toast = useToast();
  const seen = useRef(new Map<string, string>());
  useEffect(() => {
    for (const plate of plates) {
      if (!plate) continue;
      const before = seen.current.get(plate.code);
      seen.current.set(plate.code, plate.status);
      if (before !== "slicing" || plate.status === "slicing") continue;
      if (plate.status === "ready") {
        cheerBuddy();
        toast.say(`${plate.code} is sliced. Have a look round it.`);
      } else if (plate.status === "failed") {
        sadBuddy();
        toast.oops(`${plate.code} could not be sliced.`);
      }
    }
  });
}

function Result({ plate }: { plate: PlateDetail }) {
  const slicing = useSlicing(plate.code, plate.status === "slicing");

  if (plate.status === "slicing") {
    return (
      <Card className="mx-auto max-w-[40rem] p-5 sm:p-7">
        <SlicingCard code={plate.code} seed={plate.id} slicing={slicing.data} again={plate.revision > 1} />
        <PlateLine plate={plate} />
      </Card>
    );
  }

  if (plate.status === "failed" && !plate.hasFile) {
    const raw = [plate.error, plate.errorDetail].filter(Boolean).join("\n");
    return (
      <Card className="mx-auto max-w-[40rem] p-5 sm:p-7">
        <EmptyState
          art="error"
          title={`${plate.code} could not be sliced`}
          action={
            plate.editable && (
              <ButtonLink to={`/plates/${plate.code}/edit`} kind="main" icon="pencil">
                Edit and try again
              </ButtonLink>
            )
          }
        >
          {plainSliceError(plate.error, plate.errorDetail)}
        </EmptyState>
        {raw && (
          <details className="group mt-2 min-w-0">
            <summary className="flex cursor-pointer list-none items-center gap-1.5 text-[0.86rem] font-semibold text-quiet hover:text-text [&::-webkit-details-marker]:hidden">
              <PixelIcon name="right" size={12} className="transition-transform motion-reduce:transition-none group-open:rotate-90" />
              What the slicer said
            </summary>
            <pre className="px mt-2 max-h-56 overflow-auto whitespace-pre-wrap break-words bg-well p-3 font-mono text-[0.8rem] leading-relaxed text-quiet">{raw}</pre>
          </details>
        )}
      </Card>
    );
  }

  if (!plate.hasFile) {
    return (
      <Card className="mx-auto max-w-[40rem] p-6">
        <EmptyState
          art="no-results"
          title={`${plate.code} has no sliced file`}
          action={
            <ButtonLink to={`/plates/${plate.code}`} icon="plate">
              Open plate
            </ButtonLink>
          }
        >
          It is {PLATE_LABEL[plate.status].toLowerCase()}, but there is nothing to preview.
        </EmptyState>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="squared relative h-[clamp(400px,calc(100dvh-17rem),820px)] overflow-hidden !bg-well">
        <Suspense
          fallback={
            <div className="grid size-full place-items-center">
              <EmptyState art="loading" title="Opening the preview" size="s" />
            </div>
          }
        >
          <SlicedView
            code={plate.code}
            fileKey={`${plate.revision}:${plate.slicedAt ?? ""}`}
            bed={plate.printer.bed}
            colourHex={plate.colourHex}
            filament={`${plate.filament}, ${plate.colourName}`}
            seconds={plate.seconds}
            grams={plate.grams}
          />
        </Suspense>
      </Card>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <PlateLine plate={plate} />
        <div className="flex flex-wrap gap-2.5 max-sm:w-full">
          {plate.editable && (
            <ButtonLink to={`/plates/${plate.code}/edit`} icon="pencil" className="max-sm:flex-1">
              Edit plate
            </ButtonLink>
          )}
          <ButtonLink to={`/plates/${plate.code}`} kind="main" icon="plate" className="max-sm:flex-1">
            Open plate
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}

/** What is on it and what it takes, in one line. */
function PlateLine({ plate }: { plate: PlateDetail }) {
  return (
    <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1.5 text-[0.88rem] text-quiet">
      <PlateBadge status={plate.status} size="s" />
      <span className="font-mono text-[0.84rem] text-text">{plate.code}</span>
      <span>
        {objects(plate.objectCount)} on the {plate.printer.name}
      </span>
      <FilamentChip material={plate.filament} colourName={plate.colourName} colourHex={plate.colourHex} />
      {plate.seconds != null && plate.status !== "slicing" && (
        <span className="tnum inline-flex items-center gap-1 font-mono text-[0.82rem]">
          <PixelIcon name="clock" size={12} />
          {formatDuration(plate.seconds)}
        </span>
      )}
      {plate.grams != null && plate.status !== "slicing" && (
        <span className="tnum inline-flex items-center gap-1 font-mono text-[0.82rem]">
          <PixelIcon name="weight" size={12} />
          {formatGrams(plate.grams)}
        </span>
      )}
    </div>
  );
}
