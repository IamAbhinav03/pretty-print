import type { Metadata } from "next";

import { Page } from "@/components/page";
import { PageHeader } from "@/components/page-header";
import { RoleGate } from "@/components/role-gate";
import { EmptyState } from "@/components/ui";

export const metadata: Metadata = { title: "Plates" };

export default function PlatesPage() {
  return (
    <Page>
      <PageHeader
        kicker="On the bed"
        title="Plates"
        lead="Each plate is a set of jobs sliced and sent to one printer together, with the settings they were printed with."
      />
      <RoleGate role="admin">
        <EmptyState title="No plates yet">Build one by picking jobs from the queue.</EmptyState>
      </RoleGate>
    </Page>
  );
}
