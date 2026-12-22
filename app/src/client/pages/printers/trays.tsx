import { Tag } from "@client/ui/badge";
import { Swatch } from "@client/ui/select";
import type { ToolheadReading } from "@shared/printer-state";
import type { AmsTray } from "@shared/printer-state";

import { slotName } from "./words";

/** What is in each slot of the filament box. */
export function Trays({ trays, using }: { trays: AmsTray[]; using: number | null }) {
  return (
    <div>
      <div className="mb-2 text-[0.78rem] font-semibold uppercase tracking-[0.06em] text-faint">Loaded filament</div>
      <ul aria-label="Loaded filament" className="m-0 grid list-none grid-cols-2 gap-2 p-0 sm:grid-cols-4">
        {trays.map((tray) => (
          <li
            key={tray.index}
            className={`px flex min-w-0 flex-col gap-1 bg-well p-2.5 ${tray.index === using ? "[--px-b:2px] [--px-c:var(--color-run)]" : "[--px-c:var(--color-rule)]"}`}
          >
            <span className="flex items-center justify-between gap-1">
              <span className="font-mono text-[0.76rem] font-semibold text-quiet">{slotName(tray, trays)}</span>
              {tray.index === using && <Tag className="!h-4 !px-1 !text-[0.66rem]">In use</Tag>}
            </span>
            <span className="flex min-w-0 items-center gap-1.5 text-[0.88rem] font-semibold">
              <Swatch hex={tray.type ? tray.colour : null} size={14} />
              <span className="truncate">{tray.type ?? "Empty"}</span>
            </span>
            {tray.remain != null && tray.type ? (
              <span className="text-[0.78rem] text-quiet">{tray.remain}% left</span>
            ) : (
              <span className="text-[0.78rem] text-faint">{tray.type ? "—" : "\u00a0"}</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** What is loaded in each toolhead of a printer that has several. */
export function Toolheads({ toolheads }: { toolheads: ToolheadReading[] }) {
  return (
    <div>
      <div className="mb-2 text-[0.78rem] font-semibold uppercase tracking-[0.06em] text-faint">Loaded filament</div>
      <ul aria-label="Loaded filament" className="m-0 grid list-none grid-cols-2 gap-2 p-0 sm:grid-cols-4">
        {toolheads.map((t) => (
          <li key={t.index} className={`px flex min-w-0 flex-col gap-1 bg-well p-2.5 ${t.active ? "[--px-b:2px] [--px-c:var(--color-run)]" : "[--px-c:var(--color-rule)]"}`}>
            <span className="flex items-center justify-between gap-1">
              <span className="font-mono text-[0.76rem] font-semibold text-quiet">T{t.index}</span>
              {t.active && <Tag className="!h-4 !px-1 !text-[0.66rem]">In use</Tag>}
            </span>
            <span className="flex min-w-0 items-center gap-1.5 text-[0.88rem] font-semibold">
              <Swatch hex={t.filament?.type ? t.filament.colour : null} size={14} />
              <span className="truncate">{t.filament?.type ?? "Empty"}</span>
            </span>
            <span className="tnum font-mono text-[0.78rem] text-quiet">{t.temp != null ? `${Math.round(t.temp)} °C` : "\u00a0"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
