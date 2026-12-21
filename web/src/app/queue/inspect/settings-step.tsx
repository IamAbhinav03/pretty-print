"use client";

import { useId } from "react";

import { Chip, Field, Panel, Segmented, Select, SwatchPicker, Textarea } from "@/components/ui";
import { BED_TYPES, BRIM_MODES, DEFAULT_SETTINGS, INFILL_PATTERNS, SUPPORT_MODES, type PrintSettings } from "@/lib/print-settings";
import { COLOURS, materialById } from "@/lib/materials";

import { majority, type PlateChoice, type WizardJob, type WizardPrinter } from "./plate-wizard";

const MATERIAL_ORDER = ["PLA", "PETG", "ABS", "ASA", "TPU", "PA", "PC"];

/** Filament types this printer has presets for, common ones first. */
export function materialsFor(printer: WizardPrinter) {
  const types = [...new Set(printer.filaments.map((f) => f.type))];
  return types.sort((a, b) => {
    const ia = MATERIAL_ORDER.indexOf(a);
    const ib = MATERIAL_ORDER.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
  });
}

/** Member asks map onto filament types: PLA+ is a PLA, "Admin's choice" is PLA. */
const ASK_TO_TYPE: Record<string, string> = { PLA: "PLA", "PLA+": "PLA", PETG: "PETG", ABS: "ABS", ASA: "ASA", TPU: "TPU", ANY: "PLA" };

export function defaultMaterial(printer: WizardPrinter, jobs: WizardJob[]) {
  const asked = majority(jobs.map((j) => ASK_TO_TYPE[j.material ?? "ANY"] ?? "PLA")) ?? "PLA";
  const available = materialsFor(printer);
  return available.includes(asked) ? asked : (available[0] ?? "PLA");
}

/** The makerspace's own presets first (eSUN), then Bambu's basic one, then anything of that type. */
export function defaultFilament(printer: WizardPrinter, material: string, jobs: WizardJob[]) {
  const ofType = printer.filaments.filter((f) => f.type === material);
  const wantsPlus = material === "PLA" && majority(jobs.map((j) => j.material)) === "PLA+";
  const mine = ofType.filter((f) => f.mine);
  const pick =
    (wantsPlus && mine.find((f) => /PLA ?\+/i.test(f.name))) ||
    mine.find((f) => /basic/i.test(f.name)) ||
    mine[0] ||
    ofType.find((f) => /^Bambu .*Basic/i.test(f.name)) ||
    ofType[0];
  return pick?.name ?? "";
}

/**
 * Step 2: what the plate is printed with. One filament for the whole plate:
 * the CLI cannot yet slice a plate with two (see the project notes).
 */
export function SettingsStep({
  printer,
  jobs,
  choice,
  onChange,
  painted,
}: {
  printer: WizardPrinter;
  jobs: WizardJob[];
  choice: PlateChoice;
  onChange: (next: PlateChoice | ((c: PlateChoice) => PlateChoice)) => void;
  painted: { enforce: number; block: number };
}) {
  const id = useId();
  const s = choice.settings;
  const set = (patch: Partial<PlateChoice>) => onChange((c) => ({ ...c, ...patch }));
  const setting = (patch: Partial<PrintSettings>) => onChange((c) => ({ ...c, settings: { ...c.settings, ...patch } }));

  const materials = materialsFor(printer);
  const filaments = printer.filaments.filter((f) => f.type === choice.material);
  const mismatched = jobs.filter((j) => j.material && j.material !== "ANY" && ASK_TO_TYPE[j.material] !== choice.material);
  const supportHint = SUPPORT_MODES.find((m) => m.value === s.support)?.hint;
  const changed = (Object.keys(DEFAULT_SETTINGS) as (keyof PrintSettings)[]).filter((k) => s[k] !== DEFAULT_SETTINGS[k]).length;

  return (
    <div className="grid items-start gap-[20px] lg:grid-cols-2">
      <Panel tone="aqua" title={`Printing on the ${printer.name}`}>
        <div className="flex flex-col gap-[18px]">
          <Field label="Process" htmlFor={`${id}-process`} hint="Layer height and speed family. The settings on the right adjust it.">
            <Select id={`${id}-process`} value={choice.processPreset} onChange={(e) => set({ processPreset: e.target.value })}>
              {printer.processes.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Material" htmlFor={`${id}-material`}>
            <Segmented
              ariaLabel="Material"
              options={materials.slice(0, 8)}
              value={choice.material}
              onChange={(material) => set({ material, filamentPreset: defaultFilament(printer, material, jobs) })}
            />
          </Field>
          {mismatched.length > 0 && (
            <p className="-mt-[8px] m-0 rounded-card border-2 border-ink bg-sun-wash px-[12px] py-[8px] text-[14px] text-ink">
              {mismatched.map((j) => `${j.title} asked for ${materialById(j.material).label}`).join("; ")}.
            </p>
          )}

          <Field label="Filament profile" htmlFor={`${id}-filament`} hint={`${filaments.length} profiles for ${choice.material} on this printer. Yours are listed first.`}>
            <Select id={`${id}-filament`} value={choice.filamentPreset} onChange={(e) => set({ filamentPreset: e.target.value })}>
              {[...filaments.filter((f) => f.mine), ...filaments.filter((f) => !f.mine)].map((f) => (
                <option key={f.name} value={f.name}>
                  {f.mine ? "★ " : ""}
                  {f.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Colour loaded" htmlFor={`${id}-colour`} hint="Recorded on the plate; with the AMS connected it picks the tray.">
            <SwatchPicker
              ariaLabel="Colour"
              options={COLOURS.filter((c) => c.name !== "Any colour")}
              value={choice.colourName}
              onChange={(name) => {
                const c = COLOURS.find((x) => x.name === name);
                if (c) set({ colourName: c.name, colourHex: c.hex });
              }}
            />
          </Field>

          <Field label="Build plate" htmlFor={`${id}-bed`}>
            <Select id={`${id}-bed`} value={choice.bedType} onChange={(e) => set({ bedType: e.target.value })}>
              {BED_TYPES.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Panel>

      <Panel
        tone="sun"
        title="Print settings"
        actions={
          changed > 0 ? (
            <button
              type="button"
              onClick={() => onChange((c) => ({ ...c, settings: { ...DEFAULT_SETTINGS, support: c.settings.support } }))}
              className="cursor-pointer rounded-chip border-2 border-ink bg-porcelain px-[10px] py-[2px] font-mono text-[11.5px] font-bold uppercase tracking-[0.06em] text-ink hover:bg-cream-2"
            >
              Reset {changed}
            </button>
          ) : undefined
        }
      >
        <div className="flex flex-col gap-[18px]">
          <div className="grid grid-cols-3 gap-[12px]">
            <NumberField label="Walls" value={s.wallLoops} min={1} max={12} onChange={(wallLoops) => setting({ wallLoops })} />
            <NumberField label="Top layers" value={s.topShells} min={0} max={20} onChange={(topShells) => setting({ topShells })} />
            <NumberField label="Bottom layers" value={s.bottomShells} min={0} max={20} onChange={(bottomShells) => setting({ bottomShells })} />
          </div>

          <div className="grid gap-[12px] sm:grid-cols-[1fr_auto]">
            <Field label={`Infill · ${s.infillDensity}%`} htmlFor={`${id}-infill`}>
              <input
                id={`${id}-infill`}
                type="range"
                min={0}
                max={100}
                step={5}
                value={s.infillDensity}
                onChange={(e) => setting({ infillDensity: Number(e.target.value) })}
                className="w-full accent-cherry-dk"
              />
            </Field>
            <Field label="Pattern" htmlFor={`${id}-pattern`}>
              <Select id={`${id}-pattern`} value={s.infillPattern} onChange={(e) => setting({ infillPattern: e.target.value as PrintSettings["infillPattern"] })}>
                {INFILL_PATTERNS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="Supports" htmlFor={`${id}-support`} hint={supportHint}>
            <Segmented
              ariaLabel="Supports"
              options={SUPPORT_MODES.map((m) => ({ value: m.value, label: m.label }))}
              value={s.support}
              onChange={(v) => setting({ support: v as PrintSettings["support"] })}
            />
          </Field>
          {painted.enforce + painted.block > 0 && (
            <p className="-mt-[8px] m-0 flex flex-wrap items-center gap-[6px] text-[14px] text-ink-2">
              <Chip tone="sunWash">Painted</Chip>
              {painted.enforce} enforced and {painted.block} blocked triangles.
              {s.support === "off" && " With supports off, none of it prints."}
            </p>
          )}
          {s.support !== "off" && (
            <div className="grid grid-cols-[1fr_auto] items-end gap-[12px]">
              <NumberField label="Overhang angle (°)" value={s.supportAngle} min={0} max={90} onChange={(supportAngle) => setting({ supportAngle })} />
              <label className="flex items-center gap-[8px] pb-[10px] text-[14.5px] text-ink">
                <input
                  type="checkbox"
                  checked={s.supportBuildPlateOnly}
                  onChange={(e) => setting({ supportBuildPlateOnly: e.target.checked })}
                  className="h-[18px] w-[18px] accent-cherry-dk"
                />
                From the plate only
              </label>
            </div>
          )}

          <Field label="Brim" htmlFor={`${id}-brim`}>
            <Segmented
              ariaLabel="Brim"
              options={BRIM_MODES.map((m) => ({ value: m.value, label: m.label }))}
              value={s.brim}
              onChange={(v) => setting({ brim: v as PrintSettings["brim"] })}
            />
          </Field>
          <div className="grid grid-cols-2 gap-[12px]">
            {s.brim !== "no_brim" && (
              <NumberField label="Brim width (mm)" value={s.brimWidth} min={0} max={30} step={0.5} onChange={(brimWidth) => setting({ brimWidth })} />
            )}
            <NumberField label="Raft layers" value={s.raftLayers} min={0} max={10} onChange={(raftLayers) => setting({ raftLayers })} />
          </div>

          <label className="flex items-start gap-[10px] border-t-2 border-dashed border-rule pt-[14px] text-[14.5px] leading-[1.45] text-ink">
            <input
              type="checkbox"
              checked={choice.arrange}
              onChange={(e) => set({ arrange: e.target.checked })}
              className="mt-[2px] h-[18px] w-[18px] accent-cherry-dk"
            />
            <span>
              <span className="font-bold">Let the slicer arrange the plate.</span> Keeps your orientations; spaces the
              models and their copies out. Untick to print exactly where they sit on the bed.
            </span>
          </label>

          <Field label="Notes for the plate" htmlFor={`${id}-notes`} optional>
            <Textarea
              id={`${id}-notes`}
              rows={2}
              value={choice.notes}
              onChange={(e) => set({ notes: e.target.value })}
              placeholder="Anything for whoever takes it off the bed."
              maxLength={1000}
            />
          </Field>
        </div>
      </Panel>
    </div>
  );
}

function NumberField({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (n: number) => void;
}) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id}>
      <input
        id={id}
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(Math.max(min, Math.min(max, n)));
        }}
        className="w-full rounded-card border-[3px] border-ink bg-porcelain px-[12px] py-[9px] font-mono text-[15px] text-ink"
      />
    </Field>
  );
}
