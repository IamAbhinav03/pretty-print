import type { Metadata } from "next";
import type { ReactNode } from "react";

import { Page } from "@/components/page";
import { PageHeader } from "@/components/page-header";
import {
  Avatar,
  Button,
  Card,
  Chip,
  EmptyState,
  Field,
  Input,
  Panel,
  ProgressBar,
  Select,
  Spinner,
  Stat,
  StatusChip,
  Stepper,
  Textarea,
} from "@/components/ui";
import { JOB_STATUSES } from "@/lib/status";
import { DesignDemo } from "./design-demo";

export const metadata: Metadata = { title: "Components" };

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="mt-[36px]">
      <h2 className="m-0 text-[24px] leading-tight">{title}</h2>
      {note && <p className="m-0 mt-[6px] max-w-[70ch] text-[15px] leading-[1.5] text-ink-2">{note}</p>}
      <div className="mt-[16px]">{children}</div>
    </section>
  );
}

export default function DesignPage() {
  return (
    <Page>
      <PageHeader
        hero
        kicker="Design system"
        title="The parts bin"
        lead="Every shared component in every state, so pages are built from the same pieces. Same counter, same ink, same enamel."
      />

      <Section title="Buttons" note="Primary commits, secondary is calm, ghost is everything else, quiet sits in toolbars. Pressing sinks the button onto its shadow.">
        <div className="flex flex-wrap items-center gap-[12px]">
          <Button size="lg">Send to printer</Button>
          <Button>Approve</Button>
          <Button variant="secondary">Add to plate</Button>
          <Button variant="ghost">Flag the model</Button>
          <Button variant="quiet">Cancel</Button>
          <Button size="sm">Small</Button>
          <Button variant="ghost" size="sm">
            Small ghost
          </Button>
          <Button disabled>Disabled</Button>
        </div>
      </Section>

      <Section title="Status" note="The word is always there; the colour backs it up. Hover a chip for what it means.">
        <div className="flex flex-wrap gap-[10px]">
          {JOB_STATUSES.map((status) => (
            <StatusChip key={status} status={status} />
          ))}
        </div>
        <div className="mt-[14px] flex flex-wrap gap-[8px]">
          <Chip dot="#0a807c">PLA</Chip>
          <Chip tone="aquaWash">Functional part</Chip>
          <Chip tone="sun">×4</Chip>
          <Chip tone="cherry">Needs a look</Chip>
          <Chip tone="mintWash">AMS slot 2</Chip>
          <Chip tone="porcelain">PP-104</Chip>
          <Chip tone="ink">H2C</Chip>
        </div>
      </Section>

      <Section title="Fields" note="Labels are typed like a docket; hints and errors are plain sentences.">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,280px),1fr))] gap-[20px]">
          <Field label="Print name" htmlFor="d-name" hint="What should we call it on the ticket?">
            <Input id="d-name" placeholder="Hook for the monitor arm" aria-describedby="d-name-hint" />
          </Field>
          <Field label="Quantity" htmlFor="d-qty" error="At least one print.">
            <Input id="d-qty" type="number" defaultValue={0} aria-invalid aria-describedby="d-qty-error" />
          </Field>
          <Field label="Printer" htmlFor="d-printer">
            <Select id="d-printer" defaultValue="P2S">
              <option value="H2C">Bambu Lab H2C</option>
              <option value="P2S">Bambu Lab P2S</option>
            </Select>
          </Field>
          <Field label="Purpose or requirements" htmlFor="d-purpose" optional className="sm:col-span-full">
            <Textarea id="d-purpose" placeholder="Needs to survive a bit of pulling. No rush." />
          </Field>
        </div>
      </Section>

      <DesignDemo />

      <Section title="Stepper" note="The admin's wizard: done, now, next — in words as well as colour.">
        <Card className="p-[20px]">
          <Stepper
            current={1}
            steps={[
              { label: "Pick jobs", hint: "3 chosen" },
              { label: "Inspect" },
              { label: "Printer & settings" },
              { label: "Slice & send" },
            ]}
          />
        </Card>
      </Section>

      <Section title="Panels and cards" note="Bar, body, trim: the recipe for every big surface. Cards are tickets; quiet cards are for dense lists.">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] items-start gap-[20px]">
          <Panel title="Waiting on you" tone="sun" foot>
            <p className="m-0 text-[15px] leading-[1.5] text-ink-2">A panel with a sun bar and a checker foot.</p>
          </Panel>
          <Panel title="Printer" tone="ink" actions={<Chip tone="mint">Idle</Chip>}>
            <p className="m-0 text-[15px] leading-[1.5] text-ink-2">An ink bar with an action on the right.</p>
          </Panel>
          <Card ticket lift className="p-[18px] pt-[22px]">
            <p className="m-0 font-mono text-[12px] font-bold tracking-[0.08em] text-ink-3">PP-104</p>
            <p className="m-0 mt-[6px] font-display text-[17px] leading-tight">Cable comb, 6 slots</p>
            <div className="mt-[10px] flex flex-wrap gap-[6px]">
              <Chip dot="#1b2126">PLA</Chip>
              <StatusChip status="in_review" size="sm" />
            </div>
          </Card>
          <Card quiet className="p-[14px]">
            <p className="m-0 text-[15px] font-bold">Quiet card</p>
            <p className="m-0 mt-[4px] text-[14px] text-ink-3">2px line, no shadow — for rows in a long list.</p>
          </Card>
        </div>
      </Section>

      <Section title="Numbers">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,180px),1fr))] gap-[16px]">
          <Stat label="Grams of PLA" value="42 g" tone="sun" hint="Estimated on the P2S" />
          <Stat label="Print time" value="1 h 12 m" tone="aqua" />
          <Stat label="In review" value="3" tone="cream" />
          <Stat label="Printed this week" value="12" tone="mint" />
        </div>
      </Section>

      <Section title="Working and progress">
        <div className="flex flex-col gap-[18px]">
          <Spinner label="Slicing on the P2S…" />
          <ProgressBar value={0.62} label="Uploading model" />
          <div className="flex items-center gap-[10px]">
            <Avatar initials="AB" />
            <Avatar initials="RU" tone="sun" />
            <Avatar initials="SG" tone="mint" size={44} />
          </div>
        </div>
      </Section>

      <Section title="Empty state">
        <EmptyState title="Nothing waiting. Enjoy the quiet." action={<Button variant="ghost">Refresh</Button>}>
          New requests land here as soon as someone sends a model.
        </EmptyState>
      </Section>
    </Page>
  );
}
