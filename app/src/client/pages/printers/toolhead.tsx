import { Dialog as Sheet, Popover } from "radix-ui";
import { useId, useState, useSyncExternalStore, type ReactNode } from "react";

import { usePrinterControl, useToolhead } from "@client/lib/api";
import { Button, IconButton } from "@client/ui/button";
import { NumberField } from "@client/ui/fields";
import { PixelIcon, type IconName } from "@client/ui/pixel/icons";
import { Tabs } from "@client/ui/tabs";
import { useToast } from "@client/ui/toast";
import type { PrinterView } from "@shared/api";
import {
  EXTRUDE_MM,
  controlProblem,
  heaterMax,
  toolheadBlocked,
  toolheadProblem,
  type Direction,
  type Heater,
  type JogAxis,
  type JogStep,
  type ToolheadInput,
} from "@shared/printer-controls";

import { Temperatures } from "./temps";
import { onlineOf } from "./words";

/** Phones get the controls as a sheet from the bottom; wider screens a dropdown under the button. */
const NARROW = "(max-width: 639px)";
function useNarrow() {
  return useSyncExternalStore(
    (changed) => {
      const list = window.matchMedia(NARROW);
      list.addEventListener("change", changed);
      return () => list.removeEventListener("change", changed);
    },
    () => window.matchMedia(NARROW).matches,
    () => false,
  );
}

/** Above the walking critter (z-15/20), like the kit's dialogs. Rises in, unless motion is turned down. */
const SURFACE = "px px-card z-50 flex flex-col outline-none [--px-c:var(--color-ink)] [--px-b:2px] [--px-dc:var(--color-ink)] motion-safe:animate-[px-rise_140ms_ease-out]";

/**
 * "Controls" on an idle printer's card: one dropdown with everything for
 * the toolhead (move, home, the bed, heat, filament). Greyed out, with the
 * reason, when the printer can't be moved. Escape or a click outside closes
 * it, focus stays inside while it is open and goes back to the button after.
 */
export function ToolheadControls({ printer }: { printer: PrinterView }) {
  const [open, setOpen] = useState(false);
  const narrow = useNarrow();
  const titleId = useId();
  const blocked = toolheadBlocked(printer);
  const title = (
    <>
      Controls <span className="text-quiet">· {printer.name}</span>
    </>
  );
  const trigger = (
    <Button size="s" icon="gear" trail="down" disabled={blocked !== null} title={blocked ?? "Move, home, heat and load filament"}>
      Controls
    </Button>
  );

  if (narrow) {
    return (
      <Sheet.Root open={open} onOpenChange={setOpen}>
        <Sheet.Trigger asChild>{trigger}</Sheet.Trigger>
        <Sheet.Portal>
          <Sheet.Overlay className="fixed inset-0 z-50 bg-on-marker/45" />
          <Sheet.Content aria-describedby={undefined} className={`${SURFACE} fixed inset-x-0 bottom-0 max-h-[90dvh] [--px-d:0px] [--px-r:14px]`}>
            <Header title={<Sheet.Title className="m-0 font-hand text-[1.3rem] leading-tight">{title}</Sheet.Title>} close={<Sheet.Close asChild><IconButton icon="x" label="Close" size="s" /></Sheet.Close>} />
            <div className="min-h-0 overflow-y-auto px-4 pb-5 pt-1">
              <Panel printer={printer} />
            </div>
          </Sheet.Content>
        </Sheet.Portal>
      </Sheet.Root>
    );
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen} modal>
      <Popover.Trigger asChild>{trigger}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="bottom"
          align="end"
          sideOffset={8}
          collisionPadding={12}
          aria-labelledby={titleId}
          className={`${SURFACE} w-[min(23.5rem,calc(100vw-24px))] max-h-[var(--radix-popover-content-available-height)] [--px-d:5px] [--px-r:12px]`}
        >
          <Header title={<h2 id={titleId} className="m-0 font-hand text-[1.3rem] leading-tight">{title}</h2>} close={<Popover.Close asChild><IconButton icon="x" label="Close" size="s" /></Popover.Close>} />
          <div className="min-h-0 overflow-y-auto px-4 pb-4 pt-1">
            <Panel printer={printer} />
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function Header({ title, close }: { title: ReactNode; close: ReactNode }) {
  return (
    <div className="flex flex-none items-center justify-between gap-3 px-4 pb-1 pt-3">
      {title}
      <span className="-mr-1.5">{close}</span>
    </div>
  );
}

const STEPS = [
  { value: "1", label: "1 mm" },
  { value: "10", label: "10 mm" },
] as const;

/** Bambu Studio's Control panel, cut down: the temperatures, a step and the arrows, the heaters, then filament. */
function Panel({ printer }: { printer: PrinterView }) {
  const toast = useToast();
  const toolhead = useToolhead();
  const control = usePrinterControl();
  const live = onlineOf(printer.live);
  const [step, setStep] = useState<JogStep>(1);
  const [temps, setTemps] = useState<Record<Heater, number>>(() => ({
    nozzle: live?.nozzleTarget && live.nozzleTarget > 0 ? Math.round(live.nozzleTarget) : 220,
    bed: live?.bedTarget && live.bedTarget > 0 ? Math.round(live.bedTarget) : 60,
  }));

  const blocked = toolheadBlocked(printer);
  const problem = (input: ToolheadInput) => toolheadProblem(input, printer);
  const twoNozzles = (live?.nozzles?.length ?? 0) >= 2;
  const side = twoNozzles && live?.activeNozzle != null ? (live.activeNozzle === 1 ? "left" : "right") : null;
  const nozzle = side ? `${side} nozzle` : "nozzle";
  const busy = toolhead.isPending ? toolhead.variables?.input : null;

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
    return <IconButton icon={icon} kind="plain" label={`${words} ${step} mm${why ? `. ${why}` : ""}`} disabled={why !== null} onClick={() => void run(input)} />;
  };

  const xyWhy = problem({ kind: "jog", axis: "x", step, dir: 1 }) ?? problem({ kind: "jog", axis: "y", step, dir: 1 });
  const extrudeWhy = problem({ kind: "extrude", dir: 1 });
  const homeWhy = controlProblem("home", printer);

  const heater = (which: Heater, label: string) => {
    const temp = temps[which];
    const why = problem({ kind: which, temp });
    const name = which === "bed" ? "bed" : nozzle;
    return {
      why,
      row: (
        <div className="flex items-center gap-2">
          <span aria-hidden className="w-[4.25rem] flex-none text-[0.88rem] font-semibold">
            {label}
          </span>
          <NumberField
            compact
            className="w-[7.5rem]"
            label={`${label} temperature in °C, 0 for off`}
            hideLabel
            value={temp}
            min={0}
            max={heaterMax(which, printer.model, live)}
            onChange={(n) => setTemps((t) => ({ ...t, [which]: n }))}
          />
          <span className="text-[0.86rem] text-quiet">°C</span>
          <Button
            size="s"
            disabled={why !== null}
            busy={busy?.kind === which && "Setting"}
            title={why ?? undefined}
            aria-label={`Set the ${name} to ${temp} °C`}
            onClick={() => void run({ kind: which, temp }, temp === 0 ? `Turning the ${name} heater off.` : `Heating the ${name} to ${temp} °C.`)}
            className="ml-auto"
          >
            Set
          </Button>
        </div>
      ),
    };
  };
  const nozzleRow = heater("nozzle", "Nozzle");
  const bedRow = heater("bed", "Bed");
  const heatWhy = nozzleRow.why ?? bedRow.why;

  return (
    <div className="flex flex-col gap-4">
      {blocked && <Why tone="block">{blocked}</Why>}
      {live && <Temperatures live={live} model={printer.model} className="px bg-well px-3 py-2.5 [--px-c:var(--color-rule)]" />}

      <Group title="Move" aside={<Tabs size="s" label="Step" items={[...STEPS]} value={String(step) as "1" | "10"} onChange={(v) => setStep(Number(v) as JogStep)} />}>
        <div className="flex items-start justify-center gap-x-8">
          <div role="group" aria-label="Toolhead" className="flex flex-col items-center gap-1.5">
            <div className="grid grid-cols-3 gap-1.5">
              <span />
              {jog("y", 1, "up", "Toolhead back")}
              <span />
              {jog("x", -1, "left", "Toolhead left")}
              <Button
                size="s"
                disabled={homeWhy !== null}
                busy={control.isPending && "…"}
                title={homeWhy ?? "Home all axes"}
                aria-label={homeWhy ? `Home. ${homeWhy}` : "Home all axes"}
                onClick={() => void home()}
                className="!size-10 !min-h-0 !px-0 !text-[0.74rem]"
              >
                Home
              </Button>
              {jog("x", 1, "right", "Toolhead right")}
              <span />
              {jog("y", -1, "down", "Toolhead forward")}
              <span />
            </div>
            <span className="text-[0.74rem] font-semibold uppercase tracking-[0.06em] text-faint">Toolhead</span>
          </div>
          <div role="group" aria-label="Bed" className="flex flex-col items-center gap-1.5">
            {jog("z", -1, "up", "Bed up")}
            <span aria-hidden className="grid size-10 place-items-center">
              <PixelIcon name="plate" size={18} className="text-faint" />
            </span>
            {jog("z", 1, "down", "Bed down")}
            <span className="text-[0.74rem] font-semibold uppercase tracking-[0.06em] text-faint">Bed</span>
          </div>
        </div>
        {!blocked && xyWhy && <Why>{xyWhy} Press Home in the middle.</Why>}
      </Group>

      <Group title="Heat" aside={side ? <span className="text-[0.8rem] text-quiet">Sets the {side} nozzle, the one in use</span> : undefined}>
        <div className="flex flex-col gap-2">
          {nozzleRow.row}
          {bedRow.row}
        </div>
        {!blocked && heatWhy && <Why>{heatWhy}</Why>}
      </Group>

      <Group title="Filament" aside={side ? <span className="text-[0.8rem] text-quiet">Through the {nozzle}</span> : undefined}>
        <div className="grid grid-cols-2 gap-2">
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
    </div>
  );
}

function Group({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-2.5 border-t border-dashed border-rule pt-3">
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h3 className="m-0 text-[0.78rem] font-semibold uppercase tracking-[0.06em] text-faint">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** Why something here can't be used, in a word or two. */
function Why({ tone, children }: { tone?: "block"; children: ReactNode }) {
  return (
    <p role={tone === "block" ? "status" : undefined} className={`m-0 flex items-start gap-2 text-[0.84rem] leading-snug ${tone === "block" ? "text-run-deep" : "text-quiet"}`}>
      <PixelIcon name={tone === "block" ? "lock" : "info"} size={12} className="mt-[3px] flex-none" />
      {children}
    </p>
  );
}
