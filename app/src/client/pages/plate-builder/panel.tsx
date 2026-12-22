import { useEffect, type ReactNode } from "react";

import { Switch } from "@client/ui/checkbox";
import { NumberField, TextArea } from "@client/ui/fields";
import { Select, Swatch } from "@client/ui/select";
import { useToast } from "@client/ui/toast";
import type { PrintOptions, PrinterView } from "@shared/api";
import { hasNozzleChoice, mm, nozzleChoices, nozzleNoun, sizeProblem } from "@shared/nozzles";
import { colourDistance, family } from "@shared/tray-match";
import { BED_TYPES, BRIM_MODES, INFILL_PATTERNS, type PrintSettings } from "@shared/print-settings";

import { isCustom, onPrinter, profileLabel, profilesOf, qualityOf, settle, settleNozzle, withProfile, type Choices } from "./choices";

/** The Quality select's value while the settings differ from the profile's. Never stored. */
const CUSTOM = "custom";

const SUPPORTS: Array<{ value: PrintSettings["support"]; label: string; hint: string }> = [
  { value: "off", label: "None", hint: "For prints that hold themselves up" },
  { value: "tree", label: "Trees", hint: "Under overhangs, easy to snap off" },
  { value: "auto", label: "Blocks", hint: "Under overhangs, sturdier" },
  { value: "painted", label: "Painted", hint: "Only where you paint them on an object" },
  { value: "painted-tree", label: "Painted trees", hint: "Tree supports only where you paint them" },
];

type Props = {
  options: PrintOptions;
  /** The tab's material: it decides the filament profiles. */
  material: string;
  colourName: string;
  colourHex: string;
  /** The chosen printer as it is now (nozzles, what is loaded), once known. */
  printerView: PrinterView | undefined;
  /** Fill an empty nozzle choice with the best one. */
  pickNozzle: boolean;
  choices: Choices;
  onChoose: (next: Choices) => void;
};

/** The marker colour of each section's title: a dot and the word, so colour is never the only cue. */
const SECTION_TONE = {
  printer: { dot: "bg-link", text: "text-link" },
  quality: { dot: "bg-plan", text: "text-plan-deep" },
  strength: { dot: "bg-run", text: "text-run-deep" },
  supports: { dot: "bg-back", text: "text-back-deep" },
  adhesion: { dot: "bg-done", text: "text-done-deep" },
  note: { dot: "bg-wait", text: "text-wait-deep" },
} as const;

function Section({ tone, title, children }: { tone: keyof typeof SECTION_TONE; title: string; children: ReactNode }) {
  const t = SECTION_TONE[tone];
  return (
    <section className="flex flex-col gap-3 border-t border-rule pt-3 first:border-t-0 first:pt-0" aria-label={title}>
      <h3 className={`m-0 flex items-center gap-2 text-[0.78rem] font-bold uppercase tracking-[0.08em] ${t.text}`}>
        <span aria-hidden className={`size-2.5 flex-none rounded-full border-[1.5px] border-ink ${t.dot}`} />
        {title}
      </h3>
      {children}
    </section>
  );
}

/** How one plate prints, in sections: everything is in view, nothing folded away. */
export function Panel({ options, material, colourName, colourHex, printerView, pickNozzle, choices: asGiven, onChoose }: Props) {
  const toast = useToast();
  const printer = options.find((p) => p.code === asGiven.printerCode) ?? options[0]!;
  // A value no select offers (another printer's profile, an old plate's) shows as the nearest one it does, never blank.
  const choices = settleNozzle(settle(asGiven, printer, material), printerView, material, colourHex, pickNozzle);
  useEffect(() => {
    if (choices !== asGiven) onChoose(choices);
  }, [choices, asGiven, onChoose]);

  const set = (patch: Partial<Choices>) => onChoose({ ...choices, ...patch });
  const setting = (patch: Partial<PrintSettings>) => set({ settings: { ...choices.settings, ...patch } });
  const s = choices.settings;
  const profiles = profilesOf(printer, material);
  const custom = isCustom(choices, printer);
  const base = qualityOf(choices.processPreset);
  const pickProfile = (processPreset: string) => {
    if (processPreset === CUSTOM) return;
    onChoose(withProfile(choices, printer, processPreset));
    if (custom) toast.note(`Settings reset to ${qualityOf(processPreset).label}.`);
  };

  return (
    <div className="flex flex-col gap-4">
      <Section tone="printer" title="Printer & filament">
        <Select
          label="Printer"
          value={printer.code}
          onChange={(code) => onChoose(onPrinter(choices, printer, options.find((p) => p.code === code)!, material))}
          options={options.map((p) => ({ value: p.code, label: p.name, disabled: p.maintenance && p.code !== printer.code, hint: p.maintenance ? "Under maintenance" : `Bed ${p.bed.width} × ${p.bed.depth} mm, ${p.bed.height} mm tall` }))}
        />
        {printerView && hasNozzleChoice(printerView, printerView.live) && (
          <NozzlePicker view={printerView} material={material} colourName={colourName} colourHex={colourHex} value={choices.extruder} onChange={(extruder) => set({ extruder })} />
        )}
        {profiles.length > 0 ? (
          <Select
            label="Filament profile"
            value={choices.filamentPreset || null}
            placeholder="Pick a profile"
            onChange={(filamentPreset) => set({ filamentPreset })}
            options={profiles.map((p) => ({ value: p.name, label: profileLabel(p.name), hint: p.mine ? "Set up by the makerspace" : undefined }))}
          />
        ) : (
          <p className="m-0 text-[0.88rem] leading-snug text-quiet" role="note">
            The {printer.name} has no {material} profile. Pick another printer, or add a {material} profile to it in Settings.
          </p>
        )}
      </Section>

      <Section tone="quality" title="Quality">
        <Select
          label="Quality"
          value={custom ? CUSTOM : choices.processPreset}
          onChange={pickProfile}
          options={[
            ...printer.processes.map((p) => ({ value: p, ...qualityOf(p) })),
            ...(custom ? [{ value: CUSTOM, label: "Custom", hint: "Your own changes. Pick a profile to start again.", disabled: true }] : []),
          ]}
          hint={
            custom ? (
              <>
                Based on {base.label}
                {base.hint && ` (${base.hint})`}.{" "}
                <button type="button" className="cursor-pointer font-semibold text-link underline underline-offset-2" onClick={() => pickProfile(choices.processPreset)}>
                  Reset to profile
                </button>
              </>
            ) : undefined
          }
        />
        <div className="grid grid-cols-2 gap-x-3 gap-y-4">
          <NumberField compact label="Top layers" value={s.topShells} min={0} max={20} onChange={(topShells) => setting({ topShells })} />
          <NumberField compact label="Bottom layers" value={s.bottomShells} min={0} max={20} onChange={(bottomShells) => setting({ bottomShells })} />
        </div>
      </Section>

      <Section tone="strength" title="Strength">
        <div className="grid grid-cols-2 gap-x-3 gap-y-4">
          <NumberField compact label="Walls" value={s.wallLoops} min={1} max={12} onChange={(wallLoops) => setting({ wallLoops })} />
          <NumberField compact label="Infill %" value={s.infillDensity} min={0} max={100} onChange={(infillDensity) => setting({ infillDensity })} />
          <Select label="Infill pattern" className="col-span-2" value={s.infillPattern} onChange={(infillPattern) => setting({ infillPattern })} options={[...INFILL_PATTERNS]} />
        </div>
      </Section>

      <Section tone="supports" title="Supports">
        <div className="grid grid-cols-2 gap-x-3 gap-y-4">
          <Select label="Supports" value={s.support} onChange={(support) => setting({ support })} options={SUPPORTS} />
          <NumberField
            compact
            label="Support angle °"
            value={s.supportAngle}
            min={0}
            max={90}
            onChange={(supportAngle) => setting({ supportAngle })}
            hint={s.support === "off" ? "Supports are off" : undefined}
          />
        </div>
        <Switch label="Supports only from the bed up" on={s.supportBuildPlateOnly} onChange={(supportBuildPlateOnly) => setting({ supportBuildPlateOnly })} />
      </Section>

      <Section tone="adhesion" title="Sticking to the bed">
        <Select label="Bed sheet" value={choices.bedType} onChange={(bedType) => set({ bedType })} options={BED_TYPES.map((b) => ({ value: b, label: b }))} />
        <div className="grid grid-cols-2 gap-x-3 gap-y-4">
          <Select label="Brim" value={s.brim} onChange={(brim) => setting({ brim })} options={[...BRIM_MODES]} />
          <NumberField compact label="Raft layers" value={s.raftLayers} min={0} max={10} onChange={(raftLayers) => setting({ raftLayers })} />
        </div>
      </Section>

      <Section tone="note" title="Notes">
        <TextArea label="Note to yourself" optional rows={2} maxLength={1000} value={choices.notes} onChange={(e) => set({ notes: e.target.value })} />
      </Section>
    </div>
  );
}

/** "red PLA", from what a nozzle reports. */
const loadedWords = (s: { type: string | null; name: string | null }) => [s.name && s.name !== s.type ? s.name : null, s.type].filter(Boolean).join(" ");

/** Which nozzle (H2) or toolhead (U1) prints the plate, with what is loaded on each. */
function NozzlePicker({
  view,
  material,
  colourName,
  colourHex,
  value,
  onChange,
}: {
  view: PrinterView;
  material: string;
  colourName: string;
  colourHex: string;
  value: number | null;
  onChange: (extruder: number) => void;
}) {
  const heads = nozzleChoices(view, view.live);
  const online = view.live?.connection === "online";
  const chosen = heads.find((h) => h.index === value);
  const loaded = chosen?.sources.filter((s) => s.loaded) ?? [];
  // On a toolchanger the toolhead is the spool: say when it holds something other than this plate's filament.
  const other =
    view.link !== "bambu" && loaded[0] && (family(loaded[0].type) !== family(material) || (loaded[0].colour != null && colourDistance(loaded[0].colour, colourHex) > 180))
      ? loaded[0]
      : null;
  return (
    <Select
      label={nozzleNoun(view)}
      value={value === null ? null : String(value)}
      placeholder={`Pick a ${nozzleNoun(view).toLowerCase()}`}
      onChange={(v) => onChange(Number(v))}
      options={heads.map((h) => {
        const problem = sizeProblem(h, view.nozzle);
        const feeds = h.sources.filter((s) => s.loaded);
        const what = [...new Set(feeds.map(loadedWords))].slice(0, 3).join(", ");
        return {
          value: String(h.index),
          label: `${h.label}${h.diameter != null ? ` · ${mm(h.diameter)}` : ""}`,
          lead: online && feeds.length === 1 ? <Swatch hex={feeds[0]!.colour} /> : undefined,
          hint: problem ?? (online ? what || "Nothing loaded" : h.active ? "In use" : undefined),
          disabled: Boolean(problem),
        };
      })}
      hint={
        other
          ? family(other.type) !== family(material)
            ? `${chosen!.label} has ${loadedWords(other)} loaded, not ${material}.`
            : `${chosen!.label} has ${loadedWords(other)} in another colour, not ${colourName.toLowerCase()}.`
          : undefined
      }
    />
  );
}
