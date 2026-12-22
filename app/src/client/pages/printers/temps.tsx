import { Tag } from "@client/ui/badge";
import { PixelIcon, type IconName } from "@client/ui/pixel/icons";
import type { PrinterState } from "@shared/printer-state";
import { mm } from "@shared/nozzles";
import type { TempReading } from "@shared/printer-temps";

import { readingsOf } from "./nozzle-words";

const ICON: Record<TempReading["key"], IconName> = { left: "nozzle", right: "nozzle", nozzle: "nozzle", bed: "plate", chamber: "printer" };

/**
 * The printer's temperatures in one line: "Nozzle 218 / 220 °C · Bed 60 / 60 °C
 * · Chamber 32 °C". On a two-nozzle printer both nozzles, the one in use
 * marked; on a toolchanger T1 to T4. Readings it has not sent are left out;
 * nothing at all, no line. `sizes` adds each nozzle's size; `nozzles: false`
 * leaves the nozzles out (the toolhead cards show them).
 */
export function Temperatures({
  live,
  model,
  className = "",
  sizes = false,
  nozzles = true,
}: {
  live: PrinterState;
  model: string;
  className?: string;
  sizes?: boolean;
  nozzles?: boolean;
}) {
  const readings = readingsOf(live, model, { nozzles });
  if (readings.length === 0) return null;
  return (
    <dl aria-label="Temperatures" className={`m-0 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[0.82rem] ${className}`}>
      {readings.map((r) => (
        <div key={r.key} className="flex items-center gap-1.5">
          <dt className="flex items-center gap-1.5 text-quiet">
            <PixelIcon name={ICON[r.kind]} size={12} className="flex-none text-faint" />
            {r.label}
            {sizes && r.size != null && <span className="font-mono text-[0.76rem] text-faint">{mm(r.size)}</span>}
            {r.inUse && <Tag className="!h-4 !px-1 !text-[0.66rem]">In use</Tag>}
          </dt>
          <dd className="tnum m-0 whitespace-nowrap font-mono font-semibold">
            {r.now}
            {r.target !== null && (
              <>
                <span aria-hidden> / </span>
                <span className="sr-only">, set to </span>
                {r.target}
              </>
            )}{" "}
            °C
          </dd>
        </div>
      ))}
    </dl>
  );
}
