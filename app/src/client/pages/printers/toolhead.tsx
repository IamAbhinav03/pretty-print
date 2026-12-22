import { useState, type ReactNode } from "react";

import { usePrinterControl, useToolhead } from "@client/lib/api";
import { Button, IconButton } from "@client/ui/button";
import { NumberField } from "@client/ui/fields";
import { Dialog } from "@client/ui/overlay";
import { PixelIcon, type IconName } from "@client/ui/pixel/icons";
import { Tabs } from "@client/ui/tabs";
import { useToast } from "@client/ui/toast";
import type { PrinterView } from "@shared/api";
import {
  EXTRUDE_MM,
  NOZZLE_TEMP_MAX,
  controlProblem,
  toolheadBlocked,
  toolheadProblem,
  type Direction,
  type JogAxis,
  type JogStep,
  type ToolheadInput,
} from "@shared/printer-controls";

import { Temperatures } from "./temps";
import { onlineOf } from "./words";

/**
 * "Move" on an idle printer's card: opens the toolhead pad. Greyed out,
 * with the reason, when the printer can't be moved.
 */
export function ToolheadButton({ printer }: { printer: PrinterView }) {
  const [open, setOpen] = useState(false);
  const blocked = toolheadBlocked(printer);
  return (
    <>
      <Button size="s" icon="grip" disabled={blocked !== null} title={blocked ?? "Jog the toolhead and bed, extrude, or heat the nozzle"} onClick={() => setOpen(true)}>
        Move
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={`Move the ${printer.name}`}>
        <Pad printer={printer} />
      </Dialog>
    </>
  );
}

const STEPS = [
  { value: "1", label: "1 mm" },
  { value: "10", label: "10 mm" },
] as const;

/** Bambu Studio's Control panel, cut down: a step, the arrows, the extruder and the nozzle heater. */
function Pad({ printer }: { printer: PrinterView }) {
  const toast = useToast();
  const toolhead = useToolhead();
  const control = usePrinterControl();
  const live = onlineOf(printer.live);
  const [step, setStep] = useState<JogStep>(1);
  const [temp, setTemp] = useState(() => (live?.nozzleTarget && live.nozzleTarget > 0 ? Math.round(live.nozzleTarget) : 220));

  const blocked = toolheadBlocked(printer);
  const problem = (input: ToolheadInput) => toolheadProblem(input, printer);
  const twoNozzles = (live?.nozzles?.length ?? 0) >= 2;
  const nozzle = !twoNozzles ? "nozzle" : live?.activeNozzle === 1 ? "left nozzle" : live?.activeNozzle === 0 ? "right nozzle" : "nozzle";

  const run = async (input: ToolheadInput, done?: string) => {
    try {
      await toolhead.mutateAsync({ code: printer.code, input });
      if (done) toast.say(done);
    } catch (error) {
      toast.oops(error);
    }
  };
  const home = async () => {
    try {
      await control.mutateAsync({ code: printer.code, action: "home" });
      toast.say(`${printer.name} is heading home.`);
    } catch (error) {
      toast.oops(error);
    }
  };

  const jog = (axis: JogAxis, dir: Direction, icon: IconName, words: string) => {
    const input: ToolheadInput = { kind: "jog", axis, step, dir };
    const why = problem(input);
    return (
      <IconButton
        icon={icon}
        kind="plain"
        label={`${words} ${step} mm${why ? `. ${why}` : ""}`}
        disabled={why !== null}
        onClick={() => void run(input)}
      />
    );
  };

  const xyWhy = problem({ kind: "jog", axis: "x", step, dir: 1 }) ?? problem({ kind: "jog", axis: "y", step, dir: 1 });
  const extrudeWhy = problem({ kind: "extrude", dir: 1 });
  const tempWhy = problem({ kind: "nozzle", temp });
  const homeWhy = controlProblem("home", printer);
  const busy = toolhead.isPending ? toolhead.variables?.input : null;

  return (
    <div className="flex flex-col gap-5">
      {blocked && <Why tone="block">{blocked}</Why>}
      {live && <Temperatures live={live} model={printer.model} className="px bg-well px-3 py-2.5 [--px-c:var(--color-rule)]" />}

      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[0.86rem] font-semibold">Each press moves</span>
        <Tabs size="s" label="Step" items={[...STEPS]} value={String(step) as "1" | "10"} onChange={(v) => setStep(Number(v) as JogStep)} />
      </div>

      <div className="flex flex-wrap items-start justify-center gap-x-10 gap-y-4">
        <Group title="Toolhead">
          <div className="grid grid-cols-3 gap-1.5">
            <span />
            {jog("y", 1, "up", "Toolhead back")}
            <span />
            {jog("x", -1, "left", "Toolhead left")}
            <IconButton icon="nozzle" kind="plain" label={homeWhy ? `Home. ${homeWhy}` : "Home all axes"} disabled={homeWhy !== null || control.isPending} onClick={() => void home()} />
            {jog("x", 1, "right", "Toolhead right")}
            <span />
            {jog("y", -1, "down", "Toolhead forward")}
            <span />
          </div>
        </Group>
        <Group title="Bed">
          <div className="flex flex-col items-center gap-1.5">
            {jog("z", -1, "up", "Bed up")}
            <span className="grid size-10 place-items-center font-mono text-[0.78rem] text-faint">Z</span>
            {jog("z", 1, "down", "Bed down")}
          </div>
        </Group>
      </div>
      {!blocked && xyWhy && <Why>{xyWhy} The middle button homes it.</Why>}

      <Group title="Extruder" aside={twoNozzles && live?.activeNozzle != null ? `Uses the ${nozzle}, the one in use` : undefined}>
        <div className="flex flex-wrap gap-2">
          <Button
            size="s"
            icon="up"
            disabled={extrudeWhy !== null}
            busy={busy?.kind === "extrude" && busy.dir < 0 && "Retracting"}
            title={extrudeWhy ?? undefined}
            onClick={() => void run({ kind: "extrude", dir: -1 }, `Pulling ${EXTRUDE_MM} mm of filament back.`)}
          >
            Retract {EXTRUDE_MM} mm
          </Button>
          <Button
            size="s"
            icon="down"
            disabled={extrudeWhy !== null}
            busy={busy?.kind === "extrude" && busy.dir > 0 && "Extruding"}
            title={extrudeWhy ?? undefined}
            onClick={() => void run({ kind: "extrude", dir: 1 }, `Pushing ${EXTRUDE_MM} mm of filament out.`)}
          >
            Extrude {EXTRUDE_MM} mm
          </Button>
        </div>
        {!blocked && extrudeWhy && <Why>{extrudeWhy}</Why>}
      </Group>

      <Group title="Nozzle temperature" aside={twoNozzles && live?.activeNozzle != null ? `The ${nozzle}` : undefined}>
        <div className="flex flex-wrap items-center gap-2">
          <NumberField compact className="w-[7.5rem]" label="Nozzle temperature" hideLabel value={temp} min={0} max={NOZZLE_TEMP_MAX} onChange={setTemp} />
          <span className="text-[0.86rem] text-quiet">°C</span>
          <Button
            size="s"
            icon="check"
            disabled={tempWhy !== null}
            busy={busy?.kind === "nozzle" && "Setting"}
            title={tempWhy ?? undefined}
            onClick={() => void run({ kind: "nozzle", temp }, temp === 0 ? `Turning the ${nozzle} heater off.` : `Heating the ${nozzle} to ${temp} °C.`)}
          >
            Set
          </Button>
        </div>
        {!blocked && tempWhy && <Why>{tempWhy}</Why>}
      </Group>
    </div>
  );
}

function Group({ title, aside, children }: { title: string; aside?: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <h3 className="m-0 flex flex-wrap items-baseline gap-x-2 text-[0.78rem] font-semibold uppercase tracking-[0.06em] text-faint">
        {title}
        {aside && <span className="text-[0.78rem] font-medium normal-case tracking-normal text-quiet">{aside}</span>}
      </h3>
      {children}
    </section>
  );
}

/** Why something here can't be used, in a word or two. */
function Why({ tone, children }: { tone?: "block"; children: ReactNode }) {
  return (
    <p role={tone === "block" ? "status" : undefined} className={`m-0 flex items-start gap-2 text-[0.86rem] leading-snug ${tone === "block" ? "text-run-deep" : "text-quiet"}`}>
      <PixelIcon name={tone === "block" ? "lock" : "info"} size={12} className="mt-[3px] flex-none" />
      {children}
    </p>
  );
}
