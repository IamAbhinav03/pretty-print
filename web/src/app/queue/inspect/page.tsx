import type { Metadata } from "next";
import Link from "next/link";

import { Page } from "@/components/page";
import { RoleGate } from "@/components/role-gate";
import { EmptyState, buttonClass } from "@/components/ui";
import { jobRef, listAllJobs } from "@/lib/jobs";
import { listPrinters } from "@/lib/plates";
import { SlicerError, listPresets } from "@/lib/slicer";

import { PlateWizard, type WizardJob, type WizardPrinter } from "./plate-wizard";

export const metadata: Metadata = { title: "Inspect" };

type Props = { searchParams: Promise<{ ids?: string }> };

export default function InspectPage({ searchParams }: Props) {
  return (
    <Page>
      <RoleGate role="admin">
        <Inspect searchParams={searchParams} />
      </RoleGate>
    </Page>
  );
}

async function Inspect({ searchParams }: Props) {
  const { ids } = await searchParams;
  const wanted = new Set(
    String(ids ?? "")
      .split(",")
      .map(Number)
      .filter((n) => Number.isInteger(n) && n > 0),
  );
  const waiting = (await listAllJobs(["in_review"])).filter((j) => wanted.has(j.id));

  if (waiting.length === 0) {
    return (
      <EmptyState
        title="Nothing to inspect"
        action={
          <Link href="/queue" className={buttonClass({ variant: "ghost" })}>
            Back to the queue
          </Link>
        }
      >
        {wanted.size
          ? "Those prints are no longer waiting: someone plated or sent them back already."
          : "Pick prints in the queue first."}
      </EmptyState>
    );
  }

  let presets: Awaited<ReturnType<typeof listPresets>>;
  try {
    presets = await listPresets();
  } catch (error) {
    return (
      <EmptyState title="The slicer is not answering">
        {error instanceof SlicerError ? error.message : "Could not load the printer profiles."} Try again in a moment.
      </EmptyState>
    );
  }

  const printers: WizardPrinter[] = (await listPrinters()).map((p) => ({
    id: p.id,
    name: p.name,
    model: p.model,
    bed: p.name === "H2C" ? "H2C" : "P2S",
    machinePreset: p.machinePreset,
    defaultProcess: p.defaultProcess,
    bedType: p.bedType,
    processes: presets.processes.filter((x) => x.compatiblePrinters.includes(p.machinePreset)).map((x) => x.name),
    filaments: presets.filaments
      .filter((x) => x.compatiblePrinters.includes(p.machinePreset))
      .map((x) => ({ name: x.name, type: x.filamentType ?? "Other", mine: x.origin === "user" })),
  }));

  const jobs: WizardJob[] = waiting.map((j) => ({
    id: j.id,
    ref: jobRef(j.id),
    title: j.title,
    owner: j.owner.name,
    quantity: j.quantity,
    material: j.materialPref,
    colourName: j.colourName,
    colourHex: j.colourHex,
    purpose: j.purpose,
    grams: j.estimateGrams,
    seconds: j.estimateSeconds,
    size: j.size,
  }));

  return <PlateWizard jobs={jobs} printers={printers} missing={wanted.size - waiting.length} />;
}
