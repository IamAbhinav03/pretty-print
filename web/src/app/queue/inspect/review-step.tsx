"use client";

import { Chip, Panel, Stat } from "@/components/ui";
import { formatDuration, formatGrams } from "@/lib/format";
import { describeSettings } from "@/lib/print-settings";

import type { Captured, PlateChoice, WizardJob, WizardPrinter } from "./plate-wizard";

/**
 * Step 3: everything that goes to the slicer, in words. The totals come
 * from the members' upload estimates (P2S, standard settings), so they are
 * a rough guide; the real numbers arrive with the slice.
 */
export function ReviewStep({
  printer,
  jobs,
  copies,
  captured,
  choice,
}: {
  printer: WizardPrinter;
  jobs: WizardJob[];
  copies: Record<number, number>;
  captured: Captured;
  choice: PlateChoice;
}) {
  const pieces = jobs.reduce((n, j) => n + (copies[j.id] ?? 1), 0);
  const grams = jobs.reduce((g, j) => g + (j.grams ?? 0) * (copies[j.id] ?? 1), 0);
  const seconds = jobs.reduce((t, j) => t + (j.seconds ?? 0) * (copies[j.id] ?? 1), 0);

  return (
    <div className="flex flex-col gap-[20px]">
      <div className="grid grid-cols-2 gap-[14px] md:grid-cols-4">
        <Stat label="Prints" value={jobs.length} tone="porcelain" />
        <Stat label="Pieces" value={pieces} tone="porcelain" />
        <Stat label="Filament, roughly" value={`~${formatGrams(grams)}`} tone="sun" />
        <Stat label="Print time, roughly" value={`~${formatDuration(seconds)}`} tone="aqua" />
      </div>

      <div className="grid items-start gap-[20px] lg:grid-cols-2">
        <Panel tone="aqua" title="On the plate" padded={false}>
          <ul className="m-0 list-none p-0">
            {jobs.map((j) => {
              const paint = captured[j.id]?.paint;
              return (
                <li key={j.id} className="flex flex-wrap items-center gap-[8px] border-b-2 border-dashed border-rule px-[18px] py-[12px] last:border-b-0">
                  <span className="font-mono text-[12px] font-bold tracking-[0.08em] text-ink-3">{j.ref}</span>
                  <span className="font-display text-[17px]">{j.title}</span>
                  <span className="ml-auto flex flex-wrap gap-[6px]">
                    <Chip tone="porcelain">× {copies[j.id] ?? 1}</Chip>
                    {paint && paint.enforce.length > 0 && <Chip tone="sunWash">{paint.enforce.length} enforced</Chip>}
                    {paint && paint.block.length > 0 && <Chip tone="cream">{paint.block.length} blocked</Chip>}
                  </span>
                </li>
              );
            })}
          </ul>
        </Panel>

        <Panel tone="sun" title="Sliced with" foot>
          <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-[18px] gap-y-[10px] text-[15px]">
            <Term>Printer</Term>
            <dd className="m-0 font-bold">{printer.machinePreset}</dd>
            <Term>Process</Term>
            <dd className="m-0">{choice.processPreset}</dd>
            <Term>Filament</Term>
            <dd className="m-0">
              {choice.filamentPreset}{" "}
              <Chip tone="porcelain" dot={choice.colourHex}>
                {choice.colourName}
              </Chip>
            </dd>
            <Term>Plate</Term>
            <dd className="m-0">{choice.bedType}</dd>
            <Term>Settings</Term>
            <dd className="m-0">{describeSettings(choice.settings)}</dd>
            <Term>Layout</Term>
            <dd className="m-0">{choice.arrange ? "Arranged by the slicer" : "Exactly as placed"}</dd>
          </dl>
          <p className="m-0 mt-[16px] border-t-2 border-dashed border-rule pt-[12px] text-[14px] leading-[1.45] text-ink-2">
            Slicing takes the prints out of the queue. If it fails they go straight back.
          </p>
        </Panel>
      </div>
    </div>
  );
}

function Term({ children }: { children: React.ReactNode }) {
  return <dt className="pt-[2px] font-mono text-[12px] font-bold uppercase tracking-[0.08em] text-ink-3">{children}</dt>;
}
