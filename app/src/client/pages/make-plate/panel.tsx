import { Button } from "@client/components/button";
import { Doodle } from "@client/components/doodles";
import { ColourDropdown, Dropdown } from "@client/components/dropdown";
import { NoteBox, NumberBox, TickBox } from "@client/components/fields";
import { Fold } from "@client/components/fold";
import { JobPicture } from "@client/components/job-picture";
import { PaperCard } from "@client/components/paper-card";
import { Sketch } from "@client/components/sketch";
import { panelFor } from "@client/lib/panel";
import type { JobView, PrintOptions } from "@shared/api";
import { colourOf, filamentById } from "@shared/filaments";
import { PRINTER_BEDS } from "@shared/geometry/printers";
import { BED_TYPES, BRIM_MODES, INFILL_PATTERNS, type PrintSettings } from "@shared/print-settings";

import { filamentsOf, mismatch, onPrinter, profilesOf, qualityOf, type Choices } from "./choices";

const SUPPORTS: Array<{ value: PrintSettings["support"]; label: string; hint: string }> = [
  { value: "off", label: "None", hint: "For prints that hold themselves up" },
  { value: "tree", label: "Trees", hint: "Under overhangs, easy to snap off" },
  { value: "auto", label: "Blocks", hint: "Under overhangs, sturdier" },
  { value: "painted", label: "Painted", hint: "Only where you paint them on a print" },
];

type Props = {
  jobs: JobView[];
  copiesOf: (jobId: number) => number;
  onCopies: (jobId: number, count: number) => void;
  onTakeOff: (jobId: number) => void;
  options: PrintOptions;
  choices: Choices;
  onChoose: (next: Choices) => void;
  /** Why it cannot be sliced yet, or null when it can. */
  reason: string | null;
  /** The bed already says so, when it is on screen next to this. */
  onBed: boolean;
  slicing: boolean;
  onSlice: () => void;
};

/** What is on the plate and how it prints. Everything rare is folded away. */
export function Panel({ jobs, copiesOf, onCopies, onTakeOff, options, choices, onChoose, reason, onBed, slicing, onSlice }: Props) {
  const printer = options.find((p) => p.id === choices.printerId)!;
  const set = (patch: Partial<Choices>) => onChoose({ ...choices, ...patch });
  const setting = (patch: Partial<PrintSettings>) => set({ settings: { ...choices.settings, ...patch } });
  const s = choices.settings;

  return (
    <PaperCard seed="plate settings" straight className="flex flex-col gap-6 max-sm:px-5 sm:px-7">
      <ul className="m-0 flex list-none flex-col gap-4 p-0">
        {jobs.map((job) => (
          <li key={job.id} className="flex items-center gap-2.5 sm:gap-3.5">
            <Sketch radius={7} seed={job.id} fill={panelFor(colourOf(choices.filament, choices.colourName)?.hex)} className="size-[58px] flex-none p-1">
              <JobPicture job={job} className="size-full" />
            </Sketch>
            <div className="min-w-0 flex-1 leading-snug">
              <p className="truncate font-bold" title={job.title}>
                {job.title}
              </p>
              <p className="text-[0.94rem] text-pencil">{job.quantity} asked for</p>
            </div>
            <NumberBox label={`Copies of ${job.title} on this plate`} hideLabel value={copiesOf(job.id)} onChange={(n) => onCopies(job.id, n)} min={1} max={50} className="w-[4rem] flex-none sm:w-[4.6rem]" />
            {jobs.length > 1 && (
              <button type="button" onClick={() => onTakeOff(job.id)} aria-label={`Take ${job.title} off the plate`} title="Take off" className="swipe -mx-2 grid size-[44px] flex-none place-items-center border-0 bg-transparent">
                <Doodle name="cross" size={20} />
              </button>
            )}
          </li>
        ))}
      </ul>

      <div className="grid grid-cols-2 items-start gap-x-4 gap-y-5 border-t-2 border-dashed border-ink/25 pt-5">
        <Dropdown
          label="Printer"
          className="col-span-2"
          value={String(printer.id)}
          onChange={(id) => onChoose(onPrinter(choices, options.find((p) => String(p.id) === id)!))}
          options={options.map((p) => ({ value: String(p.id), label: p.name, hint: `Bed ${PRINTER_BEDS[p.bed].width} by ${PRINTER_BEDS[p.bed].depth} mm` }))}
        />
        <Dropdown
          label="Filament"
          value={choices.filament}
          onChange={(filament) => set({ filament, filamentPreset: profilesOf(printer, filament)[0]?.name ?? "", colourName: colourOf(filament, choices.colourName)?.name ?? null })}
          options={filamentsOf(printer).map((f) => ({ value: f.id, label: f.label }))}
        />
        <ColourDropdown colours={filamentById(choices.filament)?.colours ?? null} value={choices.colourName} onChange={(colourName) => set({ colourName })} />
        <Mixed line={mismatch(jobs, choices)} />
        <Dropdown label="Quality" value={choices.processPreset} onChange={(processPreset) => set({ processPreset })} options={printer.processes.map((p) => ({ value: p, ...qualityOf(p) }))} />
        <Dropdown label="Supports" value={s.support} onChange={(support) => setting({ support })} options={SUPPORTS} />
      </div>

      <Fold label="More settings">
        <div className="grid grid-cols-2 items-start gap-x-4 gap-y-5">
          <NumberBox label="Infill" unit="%" value={s.infillDensity} max={100} onChange={(infillDensity) => setting({ infillDensity })} />
          <Dropdown label="Pattern" value={s.infillPattern} onChange={(infillPattern) => setting({ infillPattern })} options={[...INFILL_PATTERNS]} />
          <NumberBox label="Walls" value={s.wallLoops} min={1} max={12} onChange={(wallLoops) => setting({ wallLoops })} />
          <Dropdown label="Brim" value={s.brim} onChange={(brim) => setting({ brim })} options={[...BRIM_MODES]} />
          <NumberBox label="Top layers" value={s.topShells} max={20} onChange={(topShells) => setting({ topShells })} />
          <NumberBox label="Bottom layers" value={s.bottomShells} max={20} onChange={(bottomShells) => setting({ bottomShells })} />
          <NumberBox label="Raft layers" value={s.raftLayers} max={10} onChange={(raftLayers) => setting({ raftLayers })} />
          <NumberBox label="Support angle" unit="°" value={s.supportAngle} max={90} disabled={s.support === "off"} onChange={(supportAngle) => setting({ supportAngle })} />
          <div className="col-span-2">
            <TickBox label="Supports only from the bed up" checked={s.supportBuildPlateOnly} disabled={s.support === "off"} onChange={(supportBuildPlateOnly) => setting({ supportBuildPlateOnly })} />
          </div>
          <Dropdown
            label="Filament profile"
            className="col-span-2"
            value={choices.filamentPreset}
            onChange={(filamentPreset) => set({ filamentPreset })}
            options={profilesOf(printer, choices.filament).map((p) => ({ value: p.name, label: p.name.replace(/ @.*$/, ""), hint: p.mine ? "Set up by the makerspace" : undefined }))}
          />
          <Dropdown label="Bed sheet" className="col-span-2" value={choices.bedType} onChange={(bedType) => set({ bedType })} options={BED_TYPES.map((b) => ({ value: b, label: b }))} />
          <NoteBox label="Note to yourself" optional rows={2} maxLength={1000} className="col-span-2" value={choices.notes} onChange={(notes) => set({ notes })} />
        </div>
      </Fold>

      <div className="flex flex-col gap-3">
        <p role="status" className={`font-bold ${reason ? `text-oops ${onBed ? "lg:hidden" : ""}` : "sr-only"}`}>
          {reason ?? "Ready to slice."}
        </p>
        <Button kind="main" size="l" icon="slices" disabled={reason !== null} busy={slicing && "Sending it to the slicer"} onClick={onSlice} className="w-full">
          Slice it
        </Button>
      </div>
    </PaperCard>
  );
}

/** One plate, one filament: say who asked for something else. */
function Mixed({ line }: { line: string | null }) {
  if (!line) return null;
  return (
    <p className="col-span-2 -mt-1 text-[0.95rem] leading-snug text-pencil">
      <strong className="text-ink">A plate prints in one filament.</strong> {line}
    </p>
  );
}
