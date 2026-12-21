import type { Metadata } from "next";

import { Page } from "@/components/page";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/ui";

export const metadata: Metadata = { title: "New print" };

export default function NewPrintPage() {
  return (
    <Page>
      <PageHeader
        hero
        kicker="Order up"
        title="Send a model to the printers"
        lead="Drop an .stl or .3mf, look it over in 3D, see how many grams it takes, then say what it is for. An admin checks it before it goes on a plate."
      />
      <EmptyState title="Uploading opens in the next step">
        The drop zone, the 3D preview and the gram estimate are being built now. This page is where they will
        appear.
      </EmptyState>
    </Page>
  );
}
