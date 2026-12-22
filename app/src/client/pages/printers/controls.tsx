import { useState } from "react";

import { usePrinterControl } from "@client/lib/api";
import { Button } from "@client/ui/button";
import { Dialog } from "@client/ui/overlay";
import type { IconName } from "@client/ui/pixel/icons";
import { useToast } from "@client/ui/toast";
import type { PrinterView } from "@shared/api";
import { controlProblem, controlsShown, type PrinterAction } from "@shared/printer-controls";

import { ControlsToggle } from "./toolhead";

const LOOK: Record<PrinterAction, { icon: IconName; label: string; busy: string }> = {
  home: { icon: "nozzle", label: "Home", busy: "Homing" },
  pause: { icon: "pause", label: "Pause", busy: "Pausing" },
  resume: { icon: "play", label: "Resume", busy: "Resuming" },
  stop: { icon: "stop", label: "Cancel print", busy: "Cancelling" },
};

/**
 * The printer's own buttons, for whatever it is running (a print from
 * Bambu Studio too): Pause or Resume and Cancel while printing; when idle,
 * one Controls button that opens, inside the card, Home, the arrows, the heaters and filament.
 * A button that can't be used says why when you point at it.
 */
export function PrinterControls({
  printer,
  plateCode,
  open,
  onToggle,
  panelId,
}: {
  printer: PrinterView;
  /** Our plate on its bed, if it is one. */ plateCode?: string | null;
  /** The Controls section in the card: whether it is open, how to toggle it, and its id. */
  open: boolean;
  onToggle: () => void;
  panelId: string;
}) {
  const control = usePrinterControl();
  const toast = useToast();
  const [cancelling, setCancelling] = useState(false);
  const shown = printer.configured ? controlsShown(printer.live) : [];
  if (shown.length === 0) return null;

  const busy = control.isPending ? control.variables?.action : null;
  const run = async (action: PrinterAction) => {
    try {
      const { plate } = await control.mutateAsync({ code: printer.code, action });
      setCancelling(false);
      toast.say(
        {
          home: `${printer.name} is heading home.`,
          pause: `Pausing the print on ${printer.name}.`,
          resume: `${printer.name} is carrying on.`,
          stop: `Cancelled the print on ${printer.name}.${plate ? ` ${plate} is marked as failed.` : ""}`,
        }[action],
      );
    } catch (error) {
      toast.oops(error);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {shown.includes("home") && <ControlsToggle printer={printer} open={open} onToggle={onToggle} panelId={panelId} />}
      {shown.filter((action) => action !== "home").map((action) => {
        const problem = controlProblem(action, printer);
        const look = LOOK[action];
        return (
          <Button
            key={action}
            size="s"
            kind={action === "stop" ? "danger" : "plain"}
            icon={look.icon}
            disabled={problem !== null || (busy !== null && busy !== undefined && busy !== action)}
            busy={busy === action && look.busy}
            title={problem ?? undefined}
            onClick={() => (action === "stop" ? setCancelling(true) : void run(action))}
          >
            {look.label}
          </Button>
        );
      })}
      <Dialog
        open={cancelling}
        onClose={() => setCancelling(false)}
        title={`Cancel the print on ${printer.name}?`}
        footer={
          <>
            <Button onClick={() => setCancelling(false)}>Keep printing</Button>
            <Button kind="danger" icon="stop" busy={busy === "stop" && LOOK.stop.busy} onClick={() => void run("stop")}>
              Cancel print
            </Button>
          </>
        }
      >
        <p className="m-0 text-quiet">
          It can't be resumed.
          {plateCode && (
            <>
              {" "}
              <span className="font-mono">{plateCode}</span> is marked as failed and its copies go back to waiting.
            </>
          )}
        </p>
      </Dialog>
    </div>
  );
}
