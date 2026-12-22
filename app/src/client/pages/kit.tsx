import { useState } from "react";

import hook from "../../../test/models/hook.stl?url";

import { Button, IconButton } from "@client/components/button";
import { Dialog } from "@client/components/dialog";
import { Doodle, Scrap, Scribble, type DoodleName } from "@client/components/doodles";
import { ColourDropdown, Dropdown } from "@client/components/dropdown";
import { NoteBox, NumberBox, TextBox, TickBox } from "@client/components/fields";
import { Fold } from "@client/components/fold";
import { Loopy, type Mood } from "@client/components/loopy";
import ModelDrawing from "@client/components/model-drawing";
import { Mark, Page } from "@client/components/page";
import { PaperCard } from "@client/components/paper-card";
import { JobSticker, PlateSticker } from "@client/components/status-sticker";
import { useNotes } from "@client/components/toast";
import { panelFor } from "@client/lib/panel";
import { FILAMENTS, filamentById } from "@shared/filaments";
import { JOB_STATUSES, type JobStatus } from "@shared/status";

const MOODS: Mood[] = ["happy", "hungry", "chewing", "napping", "spinning", "sad", "cheering"];
const ICONS: DoodleName[] = ["down", "check", "cross", "plus", "back", "file", "cube", "bin", "download", "plane", "flat", "turn", "brush", "hourglass", "slices", "flag", "nozzle", "star", "uturn", "zap", "person", "note", "pause", "play", "tray", "gear"];

/** Every drawn part on one page. Only in development. */
export default function Kit() {
  const { say, oops } = useNotes();
  const [filament, setFilament] = useState<string | null>(null);
  const [colour, setColour] = useState<string | null>(null);
  const [name, setName] = useState("Phone stand");
  const [many, setMany] = useState(1);
  const [tick, setTick] = useState(true);
  const [status, setStatus] = useState<JobStatus>("in_review");
  const [open, setOpen] = useState(false);
  const hex = filamentById(filament)?.colours.find((c) => c.name === colour)?.hex;
  return (
    <Page area="member" title="Kit" heading={<>All the drawn <Mark>parts</Mark></>} lead="Every component on one page, to check them against each other.">
      <div className="flex flex-wrap items-end gap-4">
        {MOODS.map((m) => (
          <figure key={m} className="m-0 text-center font-bold">
            <Loopy mood={m} size={120} thread={hex} watching />
            {m}
          </figure>
        ))}
      </div>
      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <PaperCard seed="form" straight className="flex flex-col gap-5 p-6">
          <TextBox label="Name" value={name} onChange={setName} error={name ? null : "Give it a name."} />
          <NumberBox label="How many" value={many} onChange={setMany} min={1} max={50} />
          <Dropdown label="Filament" value={filament} onChange={(v) => (setFilament(v), setColour(null))} options={FILAMENTS.map((f) => ({ value: f.id, label: f.label, hint: f.hint }))} />
          <ColourDropdown colours={filamentById(filament)?.colours ?? null} value={colour} onChange={setColour} />
          <NoteBox label="Note" optional value="" onChange={() => {}} />
          <TickBox label="Level the bed first" checked={tick} onChange={setTick} />
          <Fold label="More settings">
            <p>Folded things.</p>
          </Fold>
        </PaperCard>
        <PaperCard seed="rest" index={1} className="flex flex-col gap-5 p-6">
          <div className="flex flex-wrap gap-3">
            {JOB_STATUSES.map((s) => (
              <JobSticker key={s} status={s} size="s" seed={s} />
            ))}
          </div>
          <div className="flex flex-wrap gap-3">
            <JobSticker status={status} onChange={setStatus} />
            <PlateSticker status="ready" onChange={() => {}} />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button kind="main" size="l" icon="plane" onClick={() => say("Sent! It is in the queue.")}>
              Send it
            </Button>
            <Button onClick={() => oops("That file does not look like a real STL.")}>Plain</Button>
            <Button disabled>Off</Button>
            <Button kind="main" onClick={() => setOpen(true)}>
              Open
            </Button>
            <IconButton icon="flat" label="Lay flat" />
            <IconButton icon="turn" label="Turn" on />
          </div>
          <div className="flex flex-wrap gap-3">
            {ICONS.map((i) => (
              <Doodle key={i} name={i} size={28} />
            ))}
          </div>
          <ModelDrawing url={hook} format="stl" colour={hex ?? "#3b7dd8"} label="a hook" className="h-72" />
        </PaperCard>
      </div>
      <ul className="card-grid mt-12">
        {FILAMENTS[0]!.colours.slice(0, 5).map((c, i) => (
          <li key={c.id}>
            <PaperCard
              seed={i + 3}
              index={i}
              panel={panelFor(c.hex)}
              picked={i === 1}
              picture={<ModelDrawing url={hook} format="stl" colour={c.hex} label="a hook" className="size-full" />}
              sticker={<JobSticker status={JOB_STATUSES[i]!} onChange={() => {}} seed={i} />}
            >
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-[1.6rem]">Coat hook</h2>
                <span className="shout text-[1.7rem]">×3</span>
              </div>
              <p className="mt-1 text-pencil">{c.name} PLA for Demo Member</p>
              <p className="code mt-3">PP-10{i}</p>
            </PaperCard>
          </li>
        ))}
      </ul>
      <p className="mt-10 text-[2rem] font-extrabold">
        What shall we <Scribble>print</Scribble>?
      </p>
      <div className="mt-6 flex items-center gap-10">
        <Scrap name="gear" colour="var(--color-blue)" />
        <Scrap name="spring" colour="var(--color-pink)" />
        <Scrap name="spark" colour="var(--color-orange)" />
        <Scrap name="nozzle" colour="var(--color-mint)" />
        <Scrap name="layers" colour="var(--color-violet)" />
        <Scrap name="calipers" colour="var(--color-ink)" />
      </div>
      <Dialog open={open} onClose={() => setOpen(false)} title="Send it back?">
        <NoteBox label="What needs fixing?" value="" onChange={() => {}} />
      </Dialog>
    </Page>
  );
}
