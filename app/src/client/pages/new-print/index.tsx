import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";

import { Button } from "@client/components/button";
import { ColourDropdown, Dropdown } from "@client/components/dropdown";
import { NoteBox, NumberBox, TextBox } from "@client/components/fields";
import { Mark, Page } from "@client/components/page";
import { PaperCard } from "@client/components/paper-card";
import { useNotes } from "@client/components/toast";
import { RequestError, saveJobPicture, useSendJob, weigh } from "@client/lib/data";
import { FILAMENTS, colourOf, filamentById } from "@shared/filaments";
import { placeInLine } from "@shared/format";
import { loadModel } from "@shared/geometry/load";
import type { LoadedModel } from "@shared/geometry/types";

import { ModelPanel } from "./model-panel";
import { Start } from "./start";
import { useFileDrop } from "./use-file-drop";
import { sizeOf, useModelFile, type ModelFile } from "./use-model-file";

/** "monitor_arm-hook_v3.stl" becomes "Monitor arm hook v3". */
function nameFrom(file: string) {
  const name = file.replace(/\.(stl|3mf)$/i, "").replace(/[_\-.\s]+/g, " ").trim().slice(0, 120);
  return name ? name[0]!.toUpperCase() + name.slice(1) : "";
}

/** Keep a drawing of the model with the job, after the page has moved on. */
async function keepPicture(jobId: number, { url, format }: ModelFile, colour: string) {
  try {
    const { drawModel } = await import("@client/three/picture");
    await saveJobPicture(jobId, await drawModel(await loadModel(url, format), colour));
  } catch (error) {
    // The queue draws missing pictures itself.
    console.warn("Could not keep the picture:", error);
  } finally {
    URL.revokeObjectURL(url);
  }
}

type Wrong = Partial<Record<"title" | "quantity" | "note" | "filament" | "colourName", string>>;

export default function NewPrint() {
  const go = useNavigate();
  const { say, oops } = useNotes();
  const send = useSendJob();
  const { chosen, upload, fraction, error, choose, setError } = useModelFile();
  const picker = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLFormElement>(null);

  const [title, setTitle] = useState("");
  const [named, setNamed] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [filament, setFilament] = useState<string | null>(null);
  const [colourName, setColourName] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [wrong, setWrong] = useState<Wrong>({});
  const [sending, setSending] = useState(false);
  const [model, setModel] = useState<LoadedModel | null>(null);
  const [weight, setWeight] = useState<{ of: string; grams: number | null } | null>(null);

  const colour = colourOf(filament, colourName);
  const fix = (field: keyof Wrong) => setWrong((w) => (w[field] ? { ...w, [field]: undefined } : w));

  const take = (file: File) => {
    if (sending) return;
    if (!choose(file)) {
      if (chosen) oops("Only STL and 3MF files can be printed. Kept the one you had.");
      return;
    }
    setModel(null);
    if (!named) setTitle(nameFrom(file.name));
    fix("title");
  };
  const over = useFileDrop(take);

  // Weigh it quietly once the filament is known. Nothing waits for this.
  const weighing = upload && filament ? `${upload.path} ${filament}` : null;
  useEffect(() => {
    if (!upload || !filament || !weighing) return;
    const stop = new AbortController();
    weigh(upload.path, filament, stop.signal).then(
      ({ grams }) => setWeight({ of: weighing, grams }),
      () => !stop.signal.aborted && setWeight({ of: weighing, grams: null }),
    );
    return () => stop.abort();
  }, [upload, filament, weighing]);
  const known = weight && weight.of === weighing ? weight : null;

  // Show what is wrong by going to the first box that is.
  const [look, setLook] = useState(0);
  useEffect(() => {
    if (look) form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [look]);

  async function submit() {
    if (!chosen || sending) return;
    const missing: Wrong = {
      title: title.trim() ? undefined : "Give it a name.",
      filament: filament ? undefined : "Pick a filament.",
      colourName: !filament || colour ? undefined : "Pick a colour.",
    };
    if (Object.values(missing).some(Boolean)) {
      setWrong(missing);
      setLook((n) => n + 1);
      return;
    }
    setWrong({});
    setSending(true);
    try {
      const uploaded = await chosen.uploading;
      const job = await send.mutateAsync({
        title: title.trim(),
        quantity,
        note: note.trim(),
        filament: filament!,
        colourName: colour!.name,
        upload: uploaded,
        size: model ? sizeOf(model) : null,
        grams: known?.grams ?? null,
      });
      void keepPicture(job.id, chosen, colour!.hex);
      say(job.place ? `Got it! ${job.title} is ${placeInLine(job.place).toLowerCase()}.` : `Got it! ${job.title} is in the queue.`);
      go("/prints");
    } catch (e) {
      setSending(false);
      if (e instanceof RequestError && Object.keys(e.fields).some((f) => f in EVERY_FIELD)) {
        setWrong(e.fields as Wrong);
        setLook((n) => n + 1);
      } else {
        oops(e);
      }
    }
  }

  return (
    <Page area="member" title="New print">
      <input
        ref={picker}
        type="file"
        accept=".stl,.3mf"
        className="hidden"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          // Lets the same file be picked again after it changed.
          e.target.value = "";
          if (file) take(file);
        }}
      />

      {!chosen ? (
        <Start over={over} error={error} onPick={() => (setError(null), picker.current?.click())} />
      ) : (
        <div className="grid gap-9 pt-8 sm:pt-10 lg:grid-cols-[1.15fr_1fr]">
          <ModelPanel
            key={chosen.url}
            chosen={chosen}
            uploaded={upload !== null}
            fraction={fraction}
            title={title}
            hex={colour?.hex}
            grams={known?.grams ?? null}
            weighing={weighing !== null && !known}
            over={over}
            onLoaded={setModel}
            onSwap={() => picker.current?.click()}
            locked={sending}
          />

          <PaperCard seed="about it" index={1} straight className="sm:px-8 sm:pb-8 sm:pt-7">
            <h1 className="mb-6 text-[2.3rem]">
              How do you <Mark>want</Mark> it?
            </h1>
            <form
              ref={form}
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
              className="flex flex-col gap-5"
            >
              <div className="grid gap-5 sm:grid-cols-[1fr_7rem] sm:gap-4">
                <TextBox label="Name" value={title} maxLength={120} error={wrong.title} onChange={(v) => (setTitle(v), setNamed(true), fix("title"))} />
                <NumberBox label="How many" value={quantity} min={1} max={50} error={wrong.quantity} onChange={(v) => (setQuantity(v), fix("quantity"))} />
              </div>
              <Dropdown
                label="Filament"
                value={filament}
                placeholder="Pick a filament"
                error={wrong.filament}
                options={FILAMENTS.map((f) => ({ value: f.id, label: f.label, hint: f.hint }))}
                onChange={(v) => {
                  setFilament(v);
                  // Keep the colour if the new filament comes in it too.
                  if (!colourOf(v, colourName)) setColourName(null);
                  fix("filament");
                }}
              />
              <ColourDropdown colours={filamentById(filament)?.colours ?? null} value={colourName} error={wrong.colourName} onChange={(v) => (setColourName(v), fix("colourName"))} />
              <NoteBox label="Note" optional rows={2} maxLength={2000} value={note} error={wrong.note} placeholder="What is it for? Anything to watch out for?" onChange={(v) => (setNote(v), fix("note"))} />
              <Button type="submit" kind="main" size="l" icon="plane" busy={sending && (upload ? "Sending it" : "Sending after the upload")} className="mt-1 w-full">
                Send it
              </Button>
            </form>
          </PaperCard>
        </div>
      )}
    </Page>
  );
}

const EVERY_FIELD: Record<keyof Wrong, true> = { title: true, quantity: true, note: true, filament: true, colourName: true };
