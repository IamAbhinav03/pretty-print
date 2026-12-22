import { Switch } from "@client/ui/checkbox";
import { NumberField, TextArea } from "@client/ui/fields";
import { PixelIcon } from "@client/ui/pixel/icons";
import { Select } from "@client/ui/select";
import type { PrintOptions } from "@shared/api";
import { PRINTER_BEDS } from "@shared/geometry/printers";
import { BED_TYPES, BRIM_MODES, INFILL_PATTERNS, type PrintSettings } from "@shared/print-settings";

import { onPrinter, profilesOf, qualityOf, type Choices } from "./choices";

const SUPPORTS: Array<{ value: PrintSettings["support"]; label: string; hint: string }> = [
  { value: "off", label: "None", hint: "For prints that hold themselves up" },
  { value: "tree", label: "Trees", hint: "Under overhangs, easy to snap off" },
  { value: "auto", label: "Blocks", hint: "Under overhangs, sturdier" },
  { value: "painted", label: "Painted", hint: "Only where you paint them on an object" },
];

type Props = {
  options: PrintOptions;
  /** The tab's material: it decides the filament profiles. */
  material: string;
  choices: Choices;
  onChoose: (next: Choices) => void;
};

/** How one plate prints. What is rarely changed is folded away. */
export function Panel({ options, material, choices, onChoose }: Props) {
  const printer = options.find((p) => p.code === choices.printerCode) ?? options[0]!;
  const set = (patch: Partial<Choices>) => onChoose({ ...choices, ...patch });
  const setting = (patch: Partial<PrintSettings>) => set({ settings: { ...choices.settings, ...patch } });
  const s = choices.settings;
  const profiles = profilesOf(printer, material);

  return (
    <div className="flex flex-col gap-4">
      <Select
        label="Printer"
        value={printer.code}
        onChange={(code) => onChoose(onPrinter(choices, options.find((p) => p.code === code)!, material))}
        options={options.map((p) => ({ value: p.code, label: p.name, hint: `Bed ${PRINTER_BEDS[p.bed].width} × ${PRINTER_BEDS[p.bed].depth} mm, ${PRINTER_BEDS[p.bed].height} mm tall` }))}
      />
      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        <Select label="Quality" value={choices.processPreset} onChange={(processPreset) => set({ processPreset })} options={printer.processes.map((p) => ({ value: p, ...qualityOf(p) }))} />
        <Select label="Supports" value={s.support} onChange={(support) => setting({ support })} options={SUPPORTS} />
      </div>

      <details className="group border-t border-rule pt-3">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-1 text-[0.9rem] font-semibold text-text [&::-webkit-details-marker]:hidden">
          More settings
          <PixelIcon name="down" size={12} className="text-quiet transition-transform group-open:rotate-180" />
        </summary>
        <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-4">
          <NumberField compact label="Infill %" value={s.infillDensity} min={0} max={100} onChange={(infillDensity) => setting({ infillDensity })} />
          <Select label="Pattern" value={s.infillPattern} onChange={(infillPattern) => setting({ infillPattern })} options={[...INFILL_PATTERNS]} />
          <NumberField compact label="Walls" value={s.wallLoops} min={1} max={12} onChange={(wallLoops) => setting({ wallLoops })} />
          <Select label="Brim" value={s.brim} onChange={(brim) => setting({ brim })} options={[...BRIM_MODES]} />
          <NumberField compact label="Top layers" value={s.topShells} min={0} max={20} onChange={(topShells) => setting({ topShells })} />
          <NumberField compact label="Bottom layers" value={s.bottomShells} min={0} max={20} onChange={(bottomShells) => setting({ bottomShells })} />
          <NumberField compact label="Raft layers" value={s.raftLayers} min={0} max={10} onChange={(raftLayers) => setting({ raftLayers })} />
          <NumberField
            compact
            label="Support angle °"
            value={s.supportAngle}
            min={0}
            max={90}
            onChange={(supportAngle) => setting({ supportAngle })}
            hint={s.support === "off" ? "Supports are off" : undefined}
          />
          <div className="col-span-2">
            <Switch label="Supports only from the bed up" on={s.supportBuildPlateOnly} onChange={(supportBuildPlateOnly) => setting({ supportBuildPlateOnly })} />
          </div>
          <Select
            label="Filament profile"
            className="col-span-2"
            value={choices.filamentPreset || null}
            placeholder="Pick a profile"
            onChange={(filamentPreset) => set({ filamentPreset })}
            options={profiles.map((p) => ({ value: p.name, label: p.name.replace(/ @.*$/, ""), hint: p.mine ? "Set up by the makerspace" : undefined }))}
          />
          <Select label="Bed sheet" className="col-span-2" value={choices.bedType} onChange={(bedType) => set({ bedType })} options={BED_TYPES.map((b) => ({ value: b, label: b }))} />
          <TextArea label="Note to yourself" optional rows={2} maxLength={1000} className="col-span-2" value={choices.notes} onChange={(e) => set({ notes: e.target.value })} />
        </div>
      </details>
    </div>
  );
}
