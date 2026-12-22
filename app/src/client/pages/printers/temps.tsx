import { Tag } from "@client/ui/badge";
import { PixelIcon, type IconName } from "@client/ui/pixel/icons";
import type { PrinterState } from "@shared/printer-state";
import { temperaturesOf, type TempReading } from "@shared/printer-temps";

const ICON: Record<TempReading["key"], IconName> = { left: "nozzle", right: "nozzle", nozzle: "nozzle", bed: "plate", chamber: "printer" };

/**
 * The printer's temperatures in one line: "Nozzle 218 / 220 °C · Bed 60 / 60 °C
 * · Chamber 32 °C". On a two-nozzle printer both nozzles, the one in use
 * marked. Readings it has not sent are left out; nothing at all, no line.
 */
export function Temperatures({ live, model, className = "" }: { live: PrinterState; model: string; className?: string }) {
  const readings = temperaturesOf(live, model);
  if (readings.length === 0) return null;
  return (
    <dl aria-label="Temperatures" className={`m-0 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[0.82rem] ${className}`}>
      {readings.map((r) => (
        <div key={r.key} className="flex items-center gap-1.5">
          <dt className="flex items-center gap-1.5 text-quiet">
            <PixelIcon name={ICON[r.key]} size={12} className="flex-none text-faint" />
            {r.label}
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
