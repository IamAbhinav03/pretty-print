import type { Metadata } from "next";
import Link from "next/link";

import { Page } from "@/components/page";
import { PageHeader } from "@/components/page-header";
import { RoleGate } from "@/components/role-gate";
import { EmptyState, buttonClass } from "@/components/ui";

export const metadata: Metadata = { title: "My prints" };

export default function MyPrintsPage() {
  return (
    <Page>
      <PageHeader
        kicker="Your tickets"
        title="My prints"
        lead="Everything you have sent, wherever it is: in review, printing, printed — or sent back with the admin's remarks."
        actions={
          <Link href="/new" className={buttonClass({ size: "lg" })}>
            New print
          </Link>
        }
      />
      <RoleGate role="user">
        <EmptyState
          title="Nothing sent yet"
          action={
            <Link href="/new" className={buttonClass({ variant: "ghost" })}>
              Send your first model
            </Link>
          }
        >
          When you send a model it shows up here as a ticket you can follow.
        </EmptyState>
      </RoleGate>
    </Page>
  );
}
