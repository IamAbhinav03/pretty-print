import type { Metadata } from "next";

import { Page } from "@/components/page";
import { PageHeader } from "@/components/page-header";
import { RoleGate } from "@/components/role-gate";
import { EmptyState } from "@/components/ui";

export const metadata: Metadata = { title: "Queue" };

export default function QueuePage() {
  return (
    <Page>
      <PageHeader
        kicker="The pass"
        title="Queue"
        lead="Models waiting for a look. Pick several, check each one on the bed, and send them to a printer together."
      />
      <RoleGate role="admin">
        <EmptyState title="Nothing waiting. Enjoy the quiet.">
          New requests land here as soon as someone sends a model.
        </EmptyState>
      </RoleGate>
    </Page>
  );
}
