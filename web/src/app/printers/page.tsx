import type { Metadata } from "next";

import { Page } from "@/components/page";
import { PageHeader } from "@/components/page-header";
import { RoleGate } from "@/components/role-gate";
import { PRINTER_BEDS } from "@/lib/geometry/printers";
import { listPrinters } from "@/lib/plates";

import { PrinterCard, type PrinterView } from "./printer-card";

export const metadata: Metadata = { title: "Printers" };

export default function PrintersPage() {
  return (
    <Page>
      <PageHeader
        kicker="The machines"
        title="Printers"
        lead="Where each printer is on the network. With these filled in, plates go straight to the printer and its progress and AMS show up here."
      />
      <RoleGate role="admin">
        <Printers />
      </RoleGate>
    </Page>
  );
}

async function Printers() {
  const rows = await listPrinters();
  const printers: PrinterView[] = rows.map((p) => {
    const bed = PRINTER_BEDS[p.name === "H2C" ? "H2C" : "P2S"];
    return {
      id: p.id,
      name: p.name,
      model: p.model,
      machinePreset: p.machinePreset,
      defaultProcess: p.defaultProcess,
      bedType: p.bedType,
      volume: `${bed.width} × ${bed.depth} × ${bed.height} mm`,
      host: p.host ?? "",
      serial: p.serial ?? "",
      hasAccessCode: Boolean(p.accessCode),
    };
  });
  return (
    <div className="grid items-start gap-[20px] lg:grid-cols-2">
      {printers.map((p) => (
        <PrinterCard key={p.id} printer={p} />
      ))}
    </div>
  );
}
