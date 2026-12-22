import type { ReactNode } from "react";

import { Splat } from "@client/components/doodles";
import { Sketch } from "@client/components/sketch";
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
        <Splat colour={plate.colourHex} size={22} />
        {plate.colourName} {plate.filament}
      </span>,
    ],
    ["Printer", plate.printer.name],
  ];
  if (plate.grams != null) facts.push(["Weight", code(formatGrams(plate.grams))]);
  if (plate.seconds != null) facts.push(["Print time", code(formatDuration(plate.seconds))]);
  if (plate.supportUsed != null) facts.push(["Supports", plate.supportUsed ? "Yes" : "None"]);

  return (
    <Sketch seed={`facts-${plate.id}`} radius={12} shadow={6} className="px-6 py-5 sm:px-8">
      {/* Every cell has a dashed line on its left; the ones at the start of a row hang outside, where they are cut off. */}
      <div className="overflow-hidden">
        <dl className="-ml-5 mb-0 mt-0 grid grid-cols-2 gap-y-4 sm:flex sm:flex-wrap">
          {facts.map(([name, value]) => (
            <div key={name} className="min-w-[7.4rem] first:col-span-2 flex-[1_0_auto] border-0 border-l-2 border-dashed border-ink/25 px-5">
              <dt className="text-[0.92rem] text-pencil">{name}</dt>
              <dd className="m-0 text-[1.2rem] sm:whitespace-nowrap font-bold">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="mt-4 border-0 border-t-2 border-dashed border-ink/20 pt-2">
        <HowMade plate={plate} />
      </div>
    </Sketch>
  );
}
