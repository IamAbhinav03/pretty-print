import { useState, type ReactNode } from "react";

import { Button, ButtonLink } from "@client/components/button";
import { Dialog } from "@client/components/dialog";
import { Fold } from "@client/components/fold";
import { Otto, type Mood } from "@client/components/otto";
import { useNotes } from "@client/components/toast";
import { useControlPlate, usePrinters, useRetryPlate } from "@client/lib/data";
import type { PlateDetail, PrinterView } from "@shared/api";

import { Progress } from "../printers/progress";
import { minutesLeft } from "../printers/words";
import { SendDialog } from "./send";

/** The one thing to do with this plate right now, or what it is waiting for. */
export function NextStep({ plate }: { plate: PlateDetail }) {
  const { data: printers, isPending } = usePrinters();
  const printer = printers?.find((p) => p.id === plate.printer.id);

  switch (plate.status) {
    case "slicing":
      return (
        <News mood="spinning" thread={plate.colourHex} title="Slicing it now">
          This can take a few minutes. You can leave this page.
        </News>
      );
    case "ready":
      // Wait for the printers, so the button does not change under someone's finger.
      return isPending ? null : <Ready plate={plate} printer={printer} />;
    case "sending":
      return (
        <News mood="spinning" thread={plate.colourHex} title={`Sending it to the ${plate.printer.name}`}>
          It starts by itself once the file is there.
        </News>
      );
    case "printing":
      return <Printing plate={plate} printer={printer} />;
    case "failed":
      return <Failed plate={plate} />;
    case "printed":
      return (
        <News title="All done">Take it off the bed and hand it over.</News>
      );
    case "cancelled":
      return (
        <div className="flex flex-col items-start gap-4">
          <News title="Taken apart">Its prints went back to the queue.</News>
          <ButtonLink to="/queue" kind="main">
            Go to the queue
          </ButtonLink>
        </div>
      );
  }
}

/** What is going on, in one big line and a small one. Otto sits next to it while something is slow or broken. */
function News({ mood, thread, title, children }: { mood?: Mood; thread?: string; title: string; children?: ReactNode }) {
  return (
    <div className="flex items-center gap-5">
      {mood && <Otto mood={mood} colour={thread} size={92} className="flex-none" />}
      <div className="min-w-0">
        <h2 className="text-[1.45rem]">{title}</h2>
        {children && <p className="mt-1 text-pencil">{children}</p>}
      </div>
    </div>
  );
}

function Ready({ plate, printer }: { plate: PlateDetail; printer?: PrinterView }) {
  const [sending, setSending] = useState(false);
  if (printer?.live?.connection === "online") {
    return (
      <div className="flex flex-col items-start gap-5">
        <News title="Ready to print">The {printer.name} is waiting for it.</News>
        <Button kind="main" size="l" icon="plane" onClick={() => setSending(true)}>
          Send to the {printer.name}
        </Button>
        <SendDialog plate={plate} printer={printer} open={sending} onClose={() => setSending(false)} />
      </div>
    );
  }
  return (
    <div className="flex flex-col items-start gap-5">
      <News title="Ready to print">
        {printer && !printer.configured ? `The ${plate.printer.name} is not set up here yet.` : `The ${plate.printer.name} is not answering.`} Print this file from a USB stick, then change the status by hand.
      </News>
      <ButtonLink href={`/api/plates/${plate.id}/file`} kind="main" size="l" icon="download" download>
        Download
      </ButtonLink>
    </div>
  );
}

function Printing({ plate, printer }: { plate: PlateDetail; printer?: PrinterView }) {
  const { say, oops } = useNotes();
  const control = useControlPlate();
  const [stopping, setStopping] = useState(false);
  const live = printer?.live;
  const ours = live?.connection === "online" && plate.taskName && live.subtask === plate.taskName ? live : null;

  if (!ours) return <News title={`Printing on the ${plate.printer.name}`}>{plate.taskName ? "Waiting for news from the printer." : "Change the status when it is done."}</News>;

  const paused = ours.gcodeState === "PAUSE";
  const left = minutesLeft(ours.remainingMinutes);
  const tell = (action: "pause" | "resume" | "stop", words: string) =>
    // A promise, not mutate's callbacks: stopping turns the plate to failed, which takes these buttons away.
    void control.mutateAsync({ id: plate.id, action }).then(() => {
      say(words);
      setStopping(false);
    }, oops);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-4">
        <News title={paused ? "Paused" : `Printing on the ${plate.printer.name}`} />
        <p className="count flex-none text-[2rem]">{Math.round(ours.percent ?? 0)}%</p>
      </div>
      <Progress percent={ours.percent ?? 0} label={`${plate.ref} print`} paused={paused} />
      <p className="code flex flex-wrap justify-between gap-x-4">
        <span>{ours.layer != null && ours.totalLayers ? `Layer ${ours.layer} of ${ours.totalLayers}` : "Getting started"}</span>
        {left && <span>{left}</span>}
      </p>
      <div className="flex flex-wrap gap-3">
        <Button icon={paused ? "play" : "pause"} busy={control.isPending && !stopping && "One moment"} onClick={() => (paused ? tell("resume", "Carrying on.") : tell("pause", "Pausing the print."))}>
          {paused ? "Resume" : "Pause"}
        </Button>
        <Button icon="cross" onClick={() => setStopping(true)}>
          Stop
        </Button>
      </div>
      <Dialog open={stopping} onClose={() => setStopping(false)} title="Stop this print?">
        <p className="mb-6">A stopped print cannot carry on later. It has to start again from the beginning.</p>
        <div className="flex flex-wrap gap-3">
          <Button kind="main" busy={control.isPending && "Stopping"} onClick={() => tell("stop", "Stopped the print.")}>
            Stop the print
          </Button>
          <Button onClick={() => setStopping(false)}>Keep printing</Button>
        </div>
      </Dialog>
    </div>
  );
}

/** What the slicer said, in words a person can act on. */
function plain(error: string | null, detail: string | null) {
  const said = `${error ?? ""} ${detail ?? ""}`.toLowerCase();
  if (/not reachable|econnrefused|fetch failed/.test(said)) return "The slicer is not answering. Wait a minute, then try again.";
  if (/timed? ?out|sigkill|sigterm/.test(said)) return "The slicer took too long and gave up. Try again, or put fewer things on the plate.";
  if (/outside|out of|beyond|boundary|not fit|too (large|big|tall)|exceed/.test(said)) return "Something does not fit on the bed. Take it apart and lay the plate out again.";
  if (/overlap|collision|conflict|too close/.test(said)) return "Two things on the plate touch each other. Take it apart and move them away from each other.";
  if (/not found|no such file/.test(said)) return "A model file has gone missing. Ask for it to be sent in again.";
  if (/empty|no (layers|object)|nothing to slice/.test(said)) return "The slicer found nothing to print. The model may be broken or far too thin.";
  return "The slicer could not make this plate. Trying again sometimes helps. If not, take it apart and check the models.";
}

function Failed({ plate }: { plate: PlateDetail }) {
  const { say, oops } = useNotes();
  const retry = useRetryPlate();
  // With a sliced file the slicer did its part, so it was the print that failed.
  const printing = plate.hasFile || plate.printError !== null;
  const raw = printing ? null : [plate.error, plate.errorDetail].filter(Boolean).join("\n");
  return (
    <div className="flex flex-col items-start gap-4">
      <News mood="sad" thread={plate.colourHex} title={printing ? "The print failed" : "Slicing failed"}>
        {printing ? (plate.printError ?? "Clear the bed, then print it again.") : plain(plate.error, plate.errorDetail)}
      </News>
      <Button kind="main" size="l" icon="turn" busy={retry.isPending && "Trying again"} onClick={() => void retry.mutateAsync(plate.id).then(() => say(plate.hasFile ? `${plate.ref} is ready to print again.` : "Slicing it again."), oops)}>
        Try again
      </Button>
      {raw && (
        <div className="w-full min-w-0">
          <Fold label="What the slicer said">
            <pre className="m-0 max-h-56 overflow-auto whitespace-pre-wrap break-words font-mono text-[0.82rem] leading-relaxed">{raw}</pre>
          </Fold>
        </div>
      )}
    </div>
  );
}
