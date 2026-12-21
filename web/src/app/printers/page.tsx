import type { Metadata } from "next";

import { Page } from "@/components/page";
import { PageHeader } from "@/components/page-header";
import { RoleGate } from "@/components/role-gate";
import { Card, Chip } from "@/components/ui";

export const metadata: Metadata = { title: "Printers" };

const PRINTERS = [
  { name: "Bambu Lab H2C", note: "Two nozzles · 330 × 320 mm bed" },
  { name: "Bambu Lab P2S", note: "One nozzle" },
];

export default function PrintersPage() {
  return (
    <Page>
      <PageHeader
        kicker="The machines"
        title="Printers"
        lead="The printers jobs can be sent to, with their live status and what is loaded in the AMS once they are connected."
      />
      <RoleGate role="admin">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] gap-[18px]">
          {PRINTERS.map((printer) => (
            <Card key={printer.name} ticket className="p-[20px] pt-[24px]">
              <div className="flex flex-wrap items-start justify-between gap-[10px]">
                <div>
                  <p className="m-0 font-display text-[21px] leading-tight">{printer.name}</p>
                  <p className="m-0 mt-[4px] font-mono text-[12px] uppercase tracking-[0.06em] text-ink-3">{printer.note}</p>
                </div>
                <Chip tone="cream" size="md">
                  Not connected
                </Chip>
              </div>
              <p className="m-0 mt-[14px] border-t-2 border-dashed border-rule pt-[12px] text-[14.5px] leading-[1.5] text-ink-2">
                Connecting over the local network needs the printer&apos;s IP address, serial number and access code.
              </p>
            </Card>
          ))}
        </div>
      </RoleGate>
    </Page>
  );
}
