import { Fold } from "@client/components/fold";
import type { PlateDetail } from "@shared/api";
import { BRIM_MODES, INFILL_PATTERNS } from "@shared/print-settings";

const SUPPORTS = { off: "None", auto: "Where needed", tree: "Tree, where needed", painted: "Only where painted" } as const;

/** "0.20mm Standard @BBL P2S" → "0.20 mm Standard" */
const tidy = (preset: string) => preset.replace(/\s*@.*$/, "").replace(/(\d)mm\b/, "$1 mm");

/** The settings a plate was sliced with, for whoever wants to know. */
export function HowMade({ plate }: { plate: PlateDetail }) {
  const s = plate.settings;
  const brim = BRIM_MODES.find((b) => b.value === s.brim)?.label ?? s.brim;
  const rows: Array<[string, string]> = [
    ["Quality", tidy(plate.processPreset)],
    ["Filament profile", tidy(plate.filamentPreset)],
    ["Walls", String(s.wallLoops)],
    ["Top and bottom", `${s.topShells} and ${s.bottomShells} layers`],
    ["Infill", `${s.infillDensity}% ${(INFILL_PATTERNS.find((p) => p.value === s.infillPattern)?.label ?? s.infillPattern).toLowerCase()}`],
    ["Supports", SUPPORTS[s.support]],
    ["Brim", s.brim === "no_brim" || s.brim === "auto_brim" ? brim : `${brim}, ${s.brimWidth} mm`],
    ...(s.raftLayers ? ([["Raft", `${s.raftLayers} layers`]] as Array<[string, string]>) : []),
    ["Bed", plate.bedType],
  ];
  return (
    <Fold label="Settings used">
      <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
        {rows.map(([name, value]) => (
          <div key={name} className="min-w-0">
            <dt className="text-[0.92rem] text-pencil">{name}</dt>
            <dd className="m-0 break-words font-bold">{value}</dd>
          </div>
        ))}
      </dl>
      {plate.hasFile && (
        <a href={`/api/plates/${plate.id}/file`} download className="mt-3 inline-flex min-h-[44px] items-center font-bold text-ink underline decoration-dashed decoration-2 underline-offset-[6px]">
          Download the sliced file
        </a>
      )}
    </Fold>
  );
}
