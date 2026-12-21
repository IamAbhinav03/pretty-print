"use client";

import { usePrinterStates } from "@/components/use-printer-states";

import { PrinterCard, type PrinterView } from "./printer-card";

/** The printer cards, kept live by polling the server's printer links. */
export function PrinterBoard({ printers }: { printers: PrinterView[] }) {
  const states = usePrinterStates();
  return (
    <div className="grid items-start gap-[20px] lg:grid-cols-2">
      {printers.map((p) => (
        <PrinterCard key={p.id} printer={p} live={states[p.id]} />
      ))}
    </div>
  );
}
