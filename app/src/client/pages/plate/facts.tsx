import type { ReactNode } from "react";

import { Swatch } from "@client/components/doodles";
import { Sheet } from "@client/components/sheet";
import type { PlateDetail } from "@shared/api";
import { formatDuration, formatGrams } from "@shared/format";

import { HowMade } from "./how-made";

/** What it prints in, on what, and what it takes: one row, with the settings folded away under it. */
export function Facts({ plate }: { plate: PlateDetail }) {
  const code = (text: string) => <span className="code">{text}</span>;
  const facts: Array<[string, ReactNode]> = [
    [
      "Filament",
      <span className="inline-flex items-center gap-2">
        <Swatch colour={plate.colourHex} size={22} />
        {plate.colourName} {plate.filament}
      </span>,
    ],
    ["Printer", plate.printer.name],
  ];
  if (plate.grams != null) facts.push(["Weight", code(formatGrams(plate.grams))]);
  if (plate.seconds != null) facts.push(["Print time", code(formatDuration(plate.seconds))]);
  if (plate.supportUsed != null) facts.push(["Supports", plate.supportUsed ? "Yes" : "None"]);

  return (
    <Sheet radius={14} shadow={4} className="px-5 py-5 sm:px-7">
      {/* Every cell has a line on its left; the ones at the start of a row hang outside, where they are cut off. */}
      <div className="overflow-hidden">
        <dl className="-ml-5 mb-0 mt-0 grid grid-cols-2 gap-y-4 sm:flex sm:flex-wrap">
          {facts.map(([name, value]) => (
            <div key={name} className="min-w-[7.4rem] first:col-span-2 flex-[1_0_auto] border-0 border-l border-solid border-ink/15 px-5">
              <dt className="text-[0.92rem] text-pencil">{name}</dt>
              <dd className="m-0 text-[1.05rem] font-semibold sm:whitespace-nowrap">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="mt-4 border-0 border-t border-solid border-ink/15 pt-2">
        <HowMade plate={plate} />
      </div>
    </Sheet>
  );
}
