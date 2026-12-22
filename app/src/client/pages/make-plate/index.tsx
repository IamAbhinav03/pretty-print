import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";

import { Button, ButtonLink } from "@client/components/button";
import { Doodle } from "@client/components/doodles";
import { Loopy } from "@client/components/loopy";
import { Mark, Page } from "@client/components/page";
import { Empty } from "@client/components/paper-card";
import { Sketch } from "@client/components/sketch";
import { useNotes } from "@client/components/toast";
import { savePlatePicture, useJobs, useMakePlate, usePrintOptions } from "@client/lib/data";
import { panelFor } from "@client/lib/panel";
import { drawPlate } from "@client/three/picture";
import { useModels } from "@client/three/use-model";
import type { JobView, PrintOptions } from "@shared/api";
import { colourOf } from "@shared/filaments";
import { matrixOf } from "@shared/geometry/placement";
import { PRINTER_BEDS } from "@shared/geometry/printers";

import type { Tool } from "./bubble";
import { copiesToDo, startChoices, type Choices } from "./choices";
import { moveTo, placeAll, setCopies, settle, startLayout, takeOff, tidy, troubles, turn, whyNot, type Models } from "./layout";
import { Panel } from "./panel";
import { Stage } from "./stage";
import { useHistory } from "./use-history";

/** /plates/new?jobs=1,2: put waiting prints on a bed and slice them. */
export default function MakePlate() {
  const [params] = useSearchParams();
  const wanted = params.get("jobs") ?? "";
  const { data: jobs, error } = useJobs();
  const options = usePrintOptions();

  const failed = error && !jobs ? error : options.error && !options.data ? options.error : null;
  if (failed) {
    return (
      <Page area="plates" title="Make a plate">
        <Empty picture={<Loopy mood="sad" size={150} />} title="Could not open the plate">
          <p>{failed.message}</p>
          <Button kind="main" onClick={() => void options.refetch()}>
            Try again
          </Button>
        </Empty>
      </Page>
    );
  }
  if (!jobs || !options.data) {
    return (
      <Page area="plates" title="Make a plate">
        <Empty picture={<Loopy mood="chewing" size={150} />} title="Getting a clean bed" />
      </Page>
    );
  }
  return <Chosen key={wanted} wanted={wanted.split(",").map(Number)} jobs={jobs} options={options.data} />;
}

function Chosen({ wanted, jobs, options }: { wanted: number[]; jobs: JobView[]; options: PrintOptions }) {
  // As they were on arrival: making the plate takes them out of the queue.
  const [chosen] = useState(() => jobs.filter((j) => wanted.includes(j.id) && j.status === "in_review"));
  if (chosen.length === 0) {
    return (
      <Page area="plates" title="Make a plate">
        <Empty picture={<Loopy mood="napping" size={150} />} title="Nothing to put on it">
          <p>Tick the prints you want in the queue first. Only waiting ones can go on a plate.</p>
          <ButtonLink to="/queue" kind="main" size="l">
            Pick from the queue
          </ButtonLink>
        </Empty>
      </Page>
    );
  }
  return <Maker jobs={chosen} pictures={new Map(jobs.map((j) => [j.id, j.pictureUrl]))} options={options} />;
}

function Maker({ jobs, pictures, options }: { jobs: JobView[]; pictures: Map<number, string | null>; options: PrintOptions }) {
  const go = useNavigate();
  const { say, oops } = useNotes();
  const make = useMakePlate();
  const [busy, setBusy] = useState(false);

  const [choices, setChoices] = useState<Choices>(() => startChoices(options, jobs));
  const printer = options.find((p) => p.id === choices.printerId)!;
  const bed = PRINTER_BEDS[printer.bed];
  const colour = colourOf(choices.filament, choices.colourName);

  /* ----- what is on the bed ----- */

  const sources = useMemo(() => jobs.map((j) => ({ url: `/api/jobs/${j.id}/mesh`, format: "stl" as const })), [jobs]);
  const states = useModels(sources);
  const models: Models = {};
  const broken: JobView[] = [];
  jobs.forEach((job, i) => {
    const state = states[`stl:${sources[i]!.url}`]!;
    if (state.status === "ready") models[job.id] = state.model;
    if (state.status === "error") broken.push(job);
  });

  const { layout, change, replace, undo } = useHistory(() => startLayout(jobs.map((j) => ({ id: j.id, copies: copiesToDo(j) }))));
  const loaded = Object.keys(models).length;
  // The first spots, once everything has loaded.
  useEffect(() => replace((l) => settle(l, models, bed)), [loaded, bed]); // eslint-disable-line react-hooks/exhaustive-deps

  const placed = placeAll(layout, models);
  const trouble = troubles(placed, bed);
  const on = jobs.filter((j) => layout.poses[j.id]);
  const countOf = (jobId: number) => layout.copies.filter((c) => c.jobId === jobId).length;

  const [picked, setPicked] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool | null>(null);
  const pick = (id: string | null) => {
    setPicked(id);
    if (!id) setTool(null);
  };

  const remove = (id: string) => {
    const { jobId } = layout.copies.find((c) => c.id === id)!;
    const last = countOf(jobId) === 1;
    if (last && on.length === 1) return say("A plate needs at least one print.");
    change((l) => (last ? takeOff(l, jobId) : { ...l, copies: l.copies.filter((c) => c.id !== id) }));
    pick(null);
  };

  const choose = (next: Choices) => {
    // Another bed: lay everything out afresh in the middle of it.
    if (next.printerId !== choices.printerId) {
      const other = PRINTER_BEDS[options.find((p) => p.id === next.printerId)!.bed];
      replace((l) => settle(tidy(l), models, other), true);
    }
    setChoices(next);
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.key.toLowerCase() !== "z") return;
      if ((e.target as HTMLElement).closest("input, textarea")) return;
      e.preventDefault();
      undo?.();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [undo]);

  /* ----- off to the slicer ----- */

  const waiting = on.some((j) => !models[j.id]);
  const advice = whyNot(trouble, printer.name);
  const reason = broken.length
    ? `Could not read ${broken[0]!.title}. ${on.length > 1 ? "Take it off the plate." : "Ask for a new file."}`
    : waiting
      ? "Loading the models."
      : !colour
        ? "Pick a colour."
        : advice;

  async function slice() {
    if (!colour || reason) return;
    setBusy(true);
    try {
      const plate = await make.mutateAsync({
        ...choices,
        colourName: colour.name,
        items: on.map((job) => ({ jobId: job.id, paint: layout.poses[job.id]!.paint, matrices: placed.filter((p) => p.copy.jobId === job.id).map((p) => matrixOf(p.transform)) })),
      });
      // The list shows this drawing. The plate is made either way.
      await drawPlate(printer.bed, placed.map((p) => ({ model: p.model, colour: colour.hex, matrix: matrixOf(p.transform) })))
        .then((png) => savePlatePicture(plate.id, png))
        .catch((e) => console.warn("Could not keep the plate's picture:", e));
      say(`${plate.ref} is being sliced.`);
      go(`/plates/${plate.id}`);
    } catch (e) {
      setBusy(false);
      oops(e);
    }
  }

  return (
    <Page area="plates" title="Make a plate" wide>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pb-6 pt-7">
        <div>
          <Link to="/queue" className="swipe -ml-2 inline-flex min-h-[40px] items-center gap-2 px-2 font-bold text-ink no-underline">
            <Doodle name="back" size={20} />
            Queue
          </Link>
          <h1 className="text-[clamp(2.3rem,4.6vw,3.3rem)]">
            Make a <Mark>plate</Mark>
          </h1>
        </div>
        <div className="flex gap-3.5">
          {undo && (
            <Button icon="uturn" onClick={undo}>
              Undo
            </Button>
          )}
          <Button onClick={() => change((l) => settle(tidy(l), models, bed))} disabled={waiting}>
            Tidy up
          </Button>
        </div>
      </div>

      <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_25.5rem]">
        <Sketch seed="stage" radius={16} shadow={6} cap={panelFor(colour?.hex)} className="lg:sticky lg:top-[92px]">
          <div data-cap className="relative h-[min(62dvh,100vw)] lg:h-[calc(100dvh-15.5rem)] lg:min-h-[30rem]">
            {waiting && !broken.length ? (
              <div className="grid size-full place-items-center">
                <Loopy mood="chewing" size={130} thread={colour?.hex} />
              </div>
            ) : (
              <Stage
                bed={bed}
                placed={placed}
                trouble={trouble}
                advice={advice}
                colour={colour?.hex ?? "#ffffff"}
                titleOf={(id) => jobs.find((j) => j.id === id)!.title}
                picked={picked}
                onPick={pick}
                tool={tool}
                onTool={setTool}
                onMove={(id, at, nudged) => change((l) => moveTo(l, id, at), nudged ? `nudge ${id}` : undefined)}
                onTurn={(jobId, rotation) => change((l) => turn(l, jobId, rotation, models, bed))}
                onPaint={(jobId, paint) => {
                  change((l) => ({ ...l, poses: { ...l.poses, [jobId]: { ...l.poses[jobId]!, paint } } }));
                  // Paint does nothing while supports are off.
                  if (paint.enforce.length && choices.settings.support === "off") setChoices((c) => ({ ...c, settings: { ...c.settings, support: "painted" } }));
                }}
                onRemove={remove}
              />
            )}
          </div>
        </Sketch>

        <Panel
          jobs={on.map((j) => ({ ...j, pictureUrl: pictures.get(j.id) ?? j.pictureUrl }))}
          copiesOf={countOf}
          onCopies={(jobId, n) => change((l) => settle(setCopies(l, jobId, n), models, bed))}
          onTakeOff={(jobId) => {
            change((l) => takeOff(l, jobId));
            pick(null);
          }}
          options={options}
          choices={choices}
          onChoose={choose}
          reason={reason}
          onBed={reason === advice}
          slicing={busy}
          onSlice={() => void slice()}
        />
      </div>
      <p className="mt-5 hidden text-pencil lg:block">Hold a print and drag it to move it. Click it to turn it or add supports. Drag the empty space to look around.</p>
    </Page>
  );
}
