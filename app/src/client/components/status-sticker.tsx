import { motion } from "motion/react";
import { Select } from "radix-ui";

import {
  PLATE_STATUS_LABEL,
  SETTABLE_JOB_STATUSES,
  SETTABLE_PLATE_STATUSES,
  STATUS_LABEL,
  type JobStatus,
  type PlateStatus,
  type SettableJobStatus,
  type SettablePlateStatus,
} from "@shared/status";

import { Doodle, type DoodleName } from "./doodles";
import { DropOption, DropPaper } from "./dropdown";
import { Sketch } from "./sketch";

type Look = { label: string; colour: string; icon: DoodleName };

const JOB: Record<JobStatus, Look> = {
  in_review: { label: STATUS_LABEL.in_review, colour: "#ffd23f", icon: "hourglass" },
  slicing: { label: STATUS_LABEL.slicing, colour: "#bba4ff", icon: "slices" },
  approved: { label: STATUS_LABEL.approved, colour: "#8fa0ff", icon: "flag" },
  printing: { label: STATUS_LABEL.printing, colour: "#ff8f3d", icon: "nozzle" },
  printed: { label: STATUS_LABEL.printed, colour: "#1fcfae", icon: "star" },
  rejected: { label: STATUS_LABEL.rejected, colour: "#ff8fb6", icon: "uturn" },
  failed: { label: STATUS_LABEL.failed, colour: "#ff5c5c", icon: "zap" },
};

const PLATE: Record<PlateStatus, Look> = {
  slicing: { ...JOB.slicing, label: PLATE_STATUS_LABEL.slicing },
  ready: { ...JOB.approved, label: PLATE_STATUS_LABEL.ready },
  sending: { label: PLATE_STATUS_LABEL.sending, colour: "#bba4ff", icon: "plane" },
  printing: { ...JOB.printing, label: PLATE_STATUS_LABEL.printing },
  printed: { ...JOB.printed, label: PLATE_STATUS_LABEL.printed },
  failed: { ...JOB.failed, label: PLATE_STATUS_LABEL.failed },
  cancelled: { label: PLATE_STATUS_LABEL.cancelled, colour: "#dcd8ea", icon: "uturn" },
};

/** A new status is stamped on: big, then smack. */
function Stamp({ look, size, children }: { look: Look; size: "s" | "m"; children?: React.ReactNode }) {
  return (
    <motion.span
      key={look.label}
      initial={{ scale: 1.7, rotate: 10, opacity: 0 }}
      animate={{ scale: 1, rotate: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 520, damping: 22 }}
      className={`inline-flex items-center gap-1.5 whitespace-nowrap font-bold ${size === "s" ? "text-[0.95rem]" : "text-[1.05rem]"}`}
    >
      <Doodle name={look.icon} size={size === "s" ? 18 : 21} weight={2.8} />
      {look.label}
      {children}
    </motion.span>
  );
}

const box = (look: Look, size: "s" | "m", seed: string | number) =>
  ({
    radius: 8,
    fill: look.colour,
    shadow: size === "s" ? 3 : 4,
    seed,
    className: `inline-flex w-fit flex-none items-center border-0 bg-transparent text-ink ${size === "s" ? "min-h-[36px] px-3 py-1" : "min-h-[44px] px-4 py-1.5"}`,
  }) as const;

/** The little picture of a status, for menus. */
const Dot = ({ look }: { look: Look }) => (
  <Sketch as="span" radius={6} fill={look.colour} lineWidth={2.2} className="grid size-[34px] flex-none place-items-center">
    <Doodle name={look.icon} size={18} />
  </Sketch>
);

type Common = { size?: "s" | "m"; seed?: string | number };

/** What state a job is in. Give it `onChange` and the sticker becomes the dropdown that changes it. */
export function JobSticker({ status, onChange, size = "m", seed = 1, busy }: { status: JobStatus; onChange?: (status: SettableJobStatus) => void; busy?: boolean } & Common) {
  const look = JOB[status];
  if (!onChange) return <Sketch as="span" {...box(look, size, seed)}><Stamp look={look} size={size} /></Sketch>;
  return (
    <Picker look={look} size={size} seed={seed} busy={busy} value={status} onChange={(v) => onChange(v as SettableJobStatus)} say={`Status: ${look.label}. Change it.`}>
      {SETTABLE_JOB_STATUSES.map((s) => (
        <DropOption key={s} value={s} label={JOB[s].label} picture={<Dot look={JOB[s]} />} hint={s === "rejected" ? "Asks for a note" : undefined} />
      ))}
    </Picker>
  );
}

/** The same for a plate. "Take apart" sends its prints back to the queue. */
export function PlateSticker({
  status,
  onChange,
  canBeReady = true,
  size = "m",
  seed = 1,
  busy,
}: { status: PlateStatus; onChange?: (status: SettablePlateStatus) => void; /** False before it has been sliced. */ canBeReady?: boolean; busy?: boolean } & Common) {
  const look = PLATE[status];
  if (!onChange) return <Sketch as="span" {...box(look, size, seed)}><Stamp look={look} size={size} /></Sketch>;
  return (
    <Picker look={look} size={size} seed={seed} busy={busy} value={status} onChange={(v) => onChange(v as SettablePlateStatus)} say={`Plate status: ${look.label}. Change it.`}>
      {SETTABLE_PLATE_STATUSES.filter((s) => s !== "ready" || canBeReady).map((s) => (
        <DropOption key={s} value={s} label={s === "cancelled" ? "Take apart" : PLATE[s].label} hint={s === "cancelled" ? "Its prints go back to the queue" : undefined} picture={<Dot look={PLATE[s]} />} />
      ))}
    </Picker>
  );
}

function Picker({ look, size, seed, busy, value, onChange, say, children }: { look: Look; size: "s" | "m"; seed: string | number; busy?: boolean; value: string; onChange: (value: string) => void; say: string; children: React.ReactNode }) {
  const shared = box(look, size, seed);
  return (
    <Select.Root value={value} onValueChange={(v) => v && v !== value && onChange(v)} disabled={busy}>
      <Select.Trigger asChild aria-label={say}>
        <Sketch as="button" type="button" {...shared} className={`lift group ${shared.className} ${busy ? "opacity-60" : ""}`}>
          <Stamp look={look} size={size}>
            <Doodle name="down" size={16} weight={3.6} className="ml-0.5 transition-transform duration-200 group-data-[state=open]:rotate-180" />
          </Stamp>
          {/* Radix wants a value inside the trigger; the sticker already says it. */}
          <span hidden>
            <Select.Value />
          </span>
        </Sketch>
      </Select.Trigger>
      <DropPaper>{children}</DropPaper>
    </Select.Root>
  );
}
