import type { Metadata } from "next";

import { Page } from "@/components/page";
import { PageHeader } from "@/components/page-header";
import { RoleGate } from "@/components/role-gate";

import { NewPrintForm } from "./new-print-form";

export const metadata: Metadata = { title: "New print" };

export default function NewPrintPage() {
  const maxUploadMb = Number(process.env.MAX_UPLOAD_MB ?? 200);
  return (
    <Page>
      <PageHeader
        hero
        kicker="Order up"
        title="Send a model to the printers"
        lead="Drop an .stl or .3mf, look it over in 3D, see how much filament it takes, then say what it is for. An admin checks it before it goes on a plate."
      />
      <RoleGate role="user">
        <NewPrintForm maxUploadMb={maxUploadMb} />
      </RoleGate>
    </Page>
  );
}
