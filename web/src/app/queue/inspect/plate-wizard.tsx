"use client";

import Link from "next/link";
import { useMemo, useRef, useState, useTransition } from "react";

import { createPlate } from "@/app/actions/plates";
import { PageHeader } from "@/components/page-header";
import { Button, Stepper, buttonClass, useToast } from "@/components/ui";
import type { PlateViewerHandle } from "@/components/viewer/plate-viewer";
import type { SupportPaint } from "@/lib/geometry/paint";
import type { PrinterId } from "@/lib/geometry/printers";
import type { Quat, Vec2 } from "@/lib/geometry/types";
import { COLOURS } from "@/lib/materials";
import { DEFAULT_SETTINGS, type PrintSettings } from "@/lib/print-settings";

import { InspectStep } from "./inspect-step";
import { ReviewStep } from "./review-step";
import { SettingsStep, defaultFilament, defaultMaterial, materialsFor } from "./settings-step";

export type WizardJob = {
  id: number;
  ref: string;
  title: string;
  owner: string;
  quantity: number;
  material: string | null;
  colourName: string | null;
  colourHex: string | null;
  purpose: string;
  grams: number | null;
  seconds: number | null;
  size: { x: number; y: number; z: number } | null;
};

export type WizardPrinter = {
  id: number;
  name: string;
  model: string;
  bed: PrinterId;
  machinePreset: string;
  defaultProcess: string;
  bedType: string;
  processes: string[];
  filaments: Array<{ name: string; type: string; mine: boolean }>;
};

/** Where each model sits, as the viewer last reported it. */
export type Pose = { rotation: Quat; position?: Vec2; paint: SupportPaint };
/** What goes to the slicer, captured when leaving the bed. */
export type Captured = Record<number, { matrix: number[]; paint: SupportPaint }>;

export type PlateChoice = {
  processPreset: string;
  material: string;
  filamentPreset: string;
  colourName: string;
  colourHex: string;
  bedType: string;
  settings: PrintSettings;
  arrange: boolean;
  notes: string;
};

const STEPS = [
  { label: "Inspect on the bed", hint: "Orient, paint supports, send back" },
  { label: "Printer & settings", hint: "Process, filament, supports" },
  { label: "Review & slice", hint: "Check it, then slice" },
];

const IDENTITY: Quat = [0, 0, 0, 1];

function majority<T>(values: T[]): T | undefined {
  const counts = new Map<T, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/**
 * Queue → plate. The models live in one place (poses), the viewer reports
 * changes back, and leaving the bed captures the exact matrices and paint
 * the slicer will get, so the later steps cannot drift from what was seen.
 */
export function PlateWizard({ jobs, printers, missing }: { jobs: WizardJob[]; printers: WizardPrinter[]; missing: number }) {
  const { toast } = useToast();
  const viewer = useRef<PlateViewerHandle>(null);
  const [step, setStep] = useState(0);
  const [active, setActive] = useState(jobs);
  const [copies, setCopies] = useState<Record<number, number>>(() => Object.fromEntries(jobs.map((j) => [j.id, j.quantity])));
  const [poses, setPoses] = useState<Record<number, Pose>>(() =>
    Object.fromEntries(jobs.map((j) => [j.id, { rotation: IDENTITY, paint: { enforce: [], block: [] } }])),
  );
  const [captured, setCaptured] = useState<Captured>({});
  const [pending, startTransition] = useTransition();

  // A big model picks the big printer.
  const tooBigForP2S = jobs.some((j) => j.size && Math.max(j.size.x, j.size.y) > 250);
  const [printerId, setPrinterId] = useState(
    () => (printers.find((p) => p.bed === (tooBigForP2S ? "H2C" : "P2S")) ?? printers[0]!).id,
  );
  const printer = printers.find((p) => p.id === printerId) ?? printers[0]!;

  const [choice, setChoice] = useState<PlateChoice>(() => initialChoice(printer, jobs));

  const changePrinter = (id: number) => {
    const next = printers.find((p) => p.id === id);
    if (!next) return;
    setPrinterId(id);
    // Presets are per printer: carry the material over, re-pick the rest.
    setChoice((c) => {
      const material = materialsFor(next).includes(c.material) ? c.material : defaultMaterial(next, active);
      return {
        ...c,
        processPreset: next.defaultProcess,
        material,
        filamentPreset: defaultFilament(next, material, active),
        bedType: next.bedType,
      };
    });
  };

  const painted = useMemo(
    () => Object.values(poses).reduce((n, p) => ({ enforce: n.enforce + p.paint.enforce.length, block: n.block + p.paint.block.length }), { enforce: 0, block: 0 }),
    [poses],
  );

  function leaveBed() {
    const objects = viewer.current?.getObjects() ?? [];
    if (objects.length < active.length || objects.some((o) => !o.matrix)) {
      toast("Some models are still loading on the bed. Give it a second.", { tone: "warn" });
      return;
    }
    const tall = objects.find((o) => o.problem === "too-tall");
    if (tall) {
      toast(`${tall.label} is too tall for the ${printer.name} as it stands. Lay it down or pick the other printer.`, { tone: "error" });
      return;
    }
    const next: Captured = {};
    for (const o of objects) next[Number(o.jobId)] = { matrix: o.matrix!, paint: o.paint };
    setCaptured(next);
    // Painting enforcers is a clear signal of what supports should be.
    if (painted.enforce > 0 && choice.settings.support === "off") {
      setChoice((c) => ({ ...c, settings: { ...c.settings, support: "painted" } }));
    }
    setStep(1);
  }

  function submit() {
    startTransition(async () => {
      const result = await createPlate({
        printerId: printer.id,
        processPreset: choice.processPreset,
        filamentPreset: choice.filamentPreset,
        material: choice.material,
        colourName: choice.colourName,
        colourHex: choice.colourHex,
        bedType: choice.bedType as PlateChoiceBed,
        settings: choice.settings,
        arrange: choice.arrange,
        notes: choice.notes,
        items: active.map((j) => ({ jobId: j.id, copies: copies[j.id] ?? 1, placement: captured[j.id]! })),
      });
      // createPlate redirects on success; anything returned is a problem.
      if (result && !result.ok) toast(result.error, { tone: "error" });
    });
  }

  if (active.length === 0) {
    return (
      <div className="py-[40px] text-center">
        <p className="m-0 font-display text-[26px]">Every print was sent back.</p>
        <Link href="/queue" className={`${buttonClass({ variant: "ghost" })} mt-[16px]`}>
          Back to the queue
        </Link>
      </div>
    );
  }

  return (
    <div className="pb-[40px]">
      <PageHeader
        kicker={`New plate · ${active.length} ${active.length === 1 ? "print" : "prints"}`}
        title={["Inspect on the bed", "Printer & settings", "Review & slice"][step]!}
        actions={
          <Link href="/queue" className={buttonClass({ variant: "quiet", size: "sm" })}>
            Leave without plating
          </Link>
        }
      />
      <div className="mb-[22px] rounded-panel border-[3px] border-ink bg-porcelain px-[20px] py-[16px] shadow-stamp">
        <Stepper steps={STEPS} current={step} />
      </div>
      {missing > 0 && step === 0 && (
        <p className="m-0 mb-[16px] text-[14.5px] text-ink-2">
          {missing} of the prints you picked are no longer waiting and were left out.
        </p>
      )}

      {step === 0 && (
        <InspectStep
          viewerRef={viewer}
          jobs={active}
          printers={printers}
          printer={printer}
          onPrinterChange={changePrinter}
          poses={poses}
          onPose={(id, pose) => setPoses((p) => ({ ...p, [id]: { ...p[id]!, ...pose } }))}
          copies={copies}
          onCopies={(id, n) => setCopies((c) => ({ ...c, [id]: n }))}
          onRejected={(ids) => setActive((a) => a.filter((j) => !ids.includes(j.id)))}
        />
      )}
      {step === 1 && <SettingsStep printer={printer} jobs={active} choice={choice} onChange={setChoice} painted={painted} />}
      {step === 2 && <ReviewStep printer={printer} jobs={active} copies={copies} captured={captured} choice={choice} />}

      <div className="sticky bottom-0 z-20 mt-[24px] flex flex-wrap items-center justify-between gap-[12px] border-t-[3px] border-ink bg-cream px-[4px] py-[14px]">
        <Button variant="ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0 || pending}>
          ← Back
        </Button>
        {step === 0 && <Button onClick={leaveBed}>Printer & settings →</Button>}
        {step === 1 && (
          <Button onClick={() => setStep(2)} disabled={!choice.processPreset || !choice.filamentPreset}>
            Review →
          </Button>
        )}
        {step === 2 && (
          <Button size="lg" onClick={submit} disabled={pending}>
            {pending ? "Starting the slicer…" : "Slice this plate"}
          </Button>
        )}
      </div>
    </div>
  );
}

type PlateChoiceBed = Parameters<typeof createPlate>[0]["bedType"];

function initialChoice(printer: WizardPrinter, jobs: WizardJob[]): PlateChoice {
  const material = defaultMaterial(printer, jobs);
  const colourName = majority(jobs.map((j) => j.colourName).filter((c): c is string => !!c && c !== "Any colour")) ?? "Black";
  const colour = COLOURS.find((c) => c.name === colourName) ?? COLOURS[1]!;
  return {
    processPreset: printer.defaultProcess,
    material,
    filamentPreset: defaultFilament(printer, material, jobs),
    colourName: colour.name,
    colourHex: colour.hex,
    bedType: printer.bedType,
    settings: DEFAULT_SETTINGS,
    arrange: true,
    notes: "",
  };
}

export { majority };
