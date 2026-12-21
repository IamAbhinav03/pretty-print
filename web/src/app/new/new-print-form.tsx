"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";

import { createJob, type CreateJobResult } from "@/app/actions/jobs";
import { ModelPreview } from "@/components/viewer/model-preview";
import {
  Button,
  Chip,
  Field,
  Input,
  Panel,
  ProgressBar,
  Segmented,
  Spinner,
  SwatchPicker,
  Textarea,
  useToast,
} from "@/components/ui";
import { formatBytes, formatDuration, formatGrams } from "@/lib/format";
import { ANY_COLOUR, COLOURS, DEFAULT_MATERIAL, MATERIALS, materialById } from "@/lib/materials";

type Uploaded = { path: string; name: string; bytes: number; format: "stl" | "3mf" };
type Estimate = { grams: number | null; seconds: number | null; size: { x: number; y: number; z: number } | null };
type EstimateState =
  | { state: "idle" }
  | { state: "running" }
  | { state: "done"; result: Estimate; filament: string }
  | { state: "failed"; message: string };

const QUANTITIES = ["1", "2", "3", "4", "6"];

/** "monitor_arm-hook_v3.stl" → "Monitor arm hook v3" */
function titleFromFile(name: string) {
  const base = name.replace(/\.(stl|3mf)$/i, "").replace(/[_\-.]+/g, " ").replace(/\s+/g, " ").trim();
  return base ? base[0]!.toUpperCase() + base.slice(1) : "";
}

/** Upload with progress. fetch() cannot report upload progress; XHR can. */
function uploadFile(file: File, onProgress: (fraction: number) => void, signal: AbortSignal) {
  return new Promise<Uploaded>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/uploads");
    xhr.setRequestHeader("x-file-name", encodeURIComponent(file.name));
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      let body: Partial<Uploaded> & { error?: string } = {};
      try {
        body = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300 && body.path) resolve(body as Uploaded);
      else reject(new Error(body.error ?? "The upload failed. Try again."));
    };
    xhr.onerror = () => reject(new Error("The connection dropped during the upload."));
    xhr.onabort = () => reject(new DOMException("Cancelled", "AbortError"));
    signal.addEventListener("abort", () => xhr.abort());
    xhr.send(file);
  });
}

export function NewPrintForm({ maxUploadMb }: { maxUploadMb: number }) {
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const uploadAbort = useRef<AbortController | null>(null);
  const estimateSeq = useRef(0);

  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<{ name: string; bytes: number; fraction: number } | null>(null);
  const [upload, setUpload] = useState<Uploaded | null>(null);
  const [estimate, setEstimate] = useState<EstimateState>({ state: "idle" });
  const [measured, setMeasured] = useState<{ x: number; y: number; z: number } | null>(null);

  const [title, setTitle] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [purpose, setPurpose] = useState("");
  const [material, setMaterial] = useState(DEFAULT_MATERIAL);
  const [colourName, setColourName] = useState(ANY_COLOUR.name);
  const [errors, setErrors] = useState<CreateJobResult["fieldErrors"]>({});
  const [pending, startTransition] = useTransition();

  const colour = COLOURS.find((c) => c.name === colourName) ?? ANY_COLOUR;

  const runEstimate = useCallback(async (path: string, materialId: string) => {
    const seq = ++estimateSeq.current;
    setEstimate({ state: "running" });
    try {
      const res = await fetch("/api/estimate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ path, material: materialId }),
      });
      const body = await res.json();
      if (seq !== estimateSeq.current) return; // a newer estimate superseded this one
      if (!res.ok) throw new Error(body.error ?? "The estimate failed.");
      setEstimate({ state: "done", result: body, filament: body.presets?.filament ?? "" });
    } catch (error) {
      if (seq !== estimateSeq.current) return;
      setEstimate({ state: "failed", message: (error as Error).message });
    }
  }, []);

  // Re-weigh when the material changes: PETG and TPU are denser than PLA.
  useEffect(() => {
    if (!upload) return;
    const timer = setTimeout(() => runEstimate(upload.path, material), 350);
    return () => clearTimeout(timer);
  }, [upload, material, runEstimate]);

  async function takeFile(file: File | undefined) {
    if (!file) return;
    if (!/\.(stl|3mf)$/i.test(file.name)) {
      toast("Only .stl and .3mf files can be printed here.", { tone: "error" });
      return;
    }
    if (file.size > maxUploadMb * 1024 * 1024) {
      toast(`That file is ${formatBytes(file.size)} — the limit is ${maxUploadMb} MB.`, { tone: "error" });
      return;
    }
    uploadAbort.current?.abort();
    const controller = new AbortController();
    uploadAbort.current = controller;
    setUpload(null);
    setEstimate({ state: "idle" });
    setMeasured(null);
    setProgress({ name: file.name, bytes: file.size, fraction: 0 });
    try {
      const saved = await uploadFile(file, (fraction) => setProgress((p) => p && { ...p, fraction }), controller.signal);
      setUpload(saved);
      setTitle((t) => t || titleFromFile(saved.name));
    } catch (error) {
      if ((error as Error).name !== "AbortError") toast((error as Error).message, { tone: "error" });
    } finally {
      setProgress(null);
    }
  }

  function reset() {
    uploadAbort.current?.abort();
    estimateSeq.current++;
    setUpload(null);
    setEstimate({ state: "idle" });
    setMeasured(null);
    setTitle("");
    setErrors({});
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!upload) return;
    setErrors({});
    const done = estimate.state === "done" ? estimate.result : null;
    startTransition(async () => {
      const result = await createJob({
        title,
        quantity: Number(quantity),
        purpose,
        material,
        colourName: colour.name,
        colourHex: colour.hex,
        upload,
        estimate: done ? { ...done, size: done.size ?? measured } : null,
      });
      // createJob redirects on success, so anything returned is a problem.
      if (result?.error) {
        setErrors(result.fieldErrors ?? {});
        toast(result.error, { tone: "error" });
      }
    });
  }

  // ---- 1. Nothing chosen yet: the drop zone. ----------------------------
  if (!upload) {
    return (
      <div>
        <label
          htmlFor="model-file"
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            takeFile(e.dataTransfer.files[0]);
          }}
          className={`block cursor-pointer rounded-panel border-[3px] border-dashed px-[24px] py-[56px] text-center transition-colors focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-cherry-dk ${
            dragging ? "border-ink bg-sun-wash" : "border-ink-3 bg-porcelain hover:border-ink hover:bg-cream-2"
          }`}
        >
          <input
            ref={inputRef}
            id="model-file"
            type="file"
            accept=".stl,.3mf"
            className="sr-only"
            disabled={progress != null}
            onChange={(e) => {
              takeFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <span aria-hidden className="mx-auto mb-[18px] flex h-[72px] w-[72px] items-center justify-center rounded-full border-[3px] border-ink bg-aqua shadow-stamp">
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 16V4M6 10l6-6 6 6M4 20h16" />
            </svg>
          </span>
          <span className="block font-display text-[24px] text-ink">
            {progress ? progress.name : dragging ? "Let go to upload" : "Drop an .stl or .3mf here"}
          </span>
          <span className="mt-[8px] block font-mono text-[12.5px] uppercase tracking-[0.06em] text-ink-3">
            {progress ? formatBytes(progress.bytes) : `or click to choose a file · up to ${maxUploadMb} MB`}
          </span>
          {progress && (
            <span className="mx-auto mt-[18px] block max-w-[420px] text-left">
              <ProgressBar value={progress.fraction} label="Uploading" />
            </span>
          )}
        </label>
        {progress && (
          <div className="mt-[12px] text-center">
            <Button variant="quiet" size="sm" onClick={() => uploadAbort.current?.abort()}>
              Cancel upload
            </Button>
          </div>
        )}
      </div>
    );
  }

  // ---- 2. Chosen: the model beside the ticket. --------------------------
  const material_ = materialById(material);
  const qty = Number(quantity) || 1;

  return (
    <form onSubmit={submit} className="grid items-start gap-[22px] lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-[16px]">
        <Panel
          tone="aqua"
          title="Your model"
          actions={
            <Button variant="ghost" size="sm" onClick={reset}>
              Replace file
            </Button>
          }
          padded={false}
        >
          <ModelPreview
            url={`/api/uploads/${upload.path.slice("uploads/".length)}`}
            format={upload.format}
            colour={colour.name === ANY_COLOUR.name ? "#d9d4c7" : colour.hex}
            fileName={upload.name}
            height={420}
            onMeasured={({ size }) => setMeasured(size)}
            onError={(message) => toast(message, { tone: "warn" })}
          />
          <div className="flex flex-wrap gap-[8px] border-t-[3px] border-ink bg-cream-2 px-[16px] py-[12px]">
            <Chip tone="porcelain">{upload.name}</Chip>
            <Chip tone="porcelain">{formatBytes(upload.bytes)}</Chip>
          </div>
        </Panel>

        <EstimateCard estimate={estimate} quantity={qty} material={material_.label} onRetry={() => runEstimate(upload.path, material)} />
      </div>

      <Panel tone="sun" title="The ticket" foot>
        <div className="flex flex-col gap-[20px]">
          <Field label="What is it?" htmlFor="title" error={errors?.title}>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Hook for the monitor arm"
              maxLength={120}
              required
            />
          </Field>

          <Field label="How many?" htmlFor="quantity-other" error={errors?.quantity}>
            <div className="flex flex-wrap items-center gap-[10px]">
              <Segmented
                ariaLabel="Quantity"
                options={QUANTITIES}
                value={QUANTITIES.includes(quantity) ? quantity : ""}
                onChange={setQuantity}
                mono
                className="min-w-[240px] flex-1"
              />
              <Input
                id="quantity-other"
                type="number"
                min={1}
                max={50}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="!w-[90px] font-mono"
                aria-label="Or type a number"
              />
            </div>
          </Field>

          <Field label="Material you'd like" htmlFor="material" hint={material_.hint} error={errors?.material}>
            <Segmented
              ariaLabel="Material"
              options={MATERIALS.map((m) => ({ value: m.id, label: m.label }))}
              value={material}
              onChange={setMaterial}
            />
          </Field>

          <Field label="Colour you're hoping for" htmlFor="colour" hint="The admin confirms what is actually loaded.">
            <SwatchPicker ariaLabel="Colour" options={COLOURS} value={colourName} onChange={setColourName} />
          </Field>

          <Field
            label="What is it for? Anything the admin should know?"
            htmlFor="purpose"
            optional
            error={errors?.purpose}
          >
            <Textarea
              id="purpose"
              rows={4}
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="Needs to hold a 2 kg monitor arm. Strength matters more than looks. No rush."
              maxLength={2000}
            />
          </Field>

          <div className="flex flex-wrap items-center gap-[14px] border-t-2 border-dashed border-rule pt-[18px]">
            <Button type="submit" size="lg" disabled={pending || !title.trim()}>
              {pending ? "Sending…" : "Send for review"}
            </Button>
            <p className="m-0 max-w-[30ch] text-[14px] leading-[1.45] text-ink-2">
              An admin looks it over before it goes on a plate. You can follow it on My prints.
            </p>
          </div>
        </div>
      </Panel>
    </form>
  );
}

function EstimateCard({
  estimate,
  quantity,
  material,
  onRetry,
}: {
  estimate: EstimateState;
  quantity: number;
  material: string;
  onRetry: () => void;
}) {
  return (
    <div className="rounded-panel border-[3px] border-ink bg-porcelain p-[18px] shadow-stamp" aria-live="polite">
      <p className="m-0 font-mono text-[12px] font-bold uppercase tracking-[0.1em] text-ink-3">
        Estimate · {material} on the P2S
      </p>
      {estimate.state === "running" || estimate.state === "idle" ? (
        <div className="mt-[12px]">
          <Spinner label="Slicing it to weigh it…" />
        </div>
      ) : estimate.state === "failed" ? (
        <div className="mt-[10px]">
          <p className="m-0 text-[15px] text-ink">
            Couldn&apos;t weigh this one: {estimate.message} You can still send it; the admin will slice it properly.
          </p>
          <Button variant="ghost" size="sm" className="mt-[10px]" onClick={onRetry}>
            Try again
          </Button>
        </div>
      ) : (
        <>
          <div className="mt-[8px] flex flex-wrap items-end gap-x-[26px] gap-y-[10px]">
            <div>
              <div className="font-display text-[40px] leading-none text-ink">{formatGrams(estimate.result.grams)}</div>
              <div className="mt-[4px] text-[14px] text-ink-2">of filament each</div>
            </div>
            <div>
              <div className="font-display text-[40px] leading-none text-ink">{formatDuration(estimate.result.seconds)}</div>
              <div className="mt-[4px] text-[14px] text-ink-2">on the printer each</div>
            </div>
            {quantity > 1 && estimate.result.grams != null && (
              <div className="rounded-card border-2 border-ink bg-sun-wash px-[12px] py-[8px]">
                <div className="font-mono text-[12px] font-bold uppercase tracking-[0.08em] text-sun-dk">All {quantity}</div>
                <div className="text-[16px] font-bold text-ink">
                  {formatGrams(estimate.result.grams * quantity)} ·{" "}
                  {formatDuration((estimate.result.seconds ?? 0) * quantity)}
                </div>
              </div>
            )}
          </div>
          <p className="m-0 mt-[12px] text-[13.5px] leading-[1.45] text-ink-3">
            Sliced as uploaded with standard settings. Supports, infill and the printer the admin picks will change it.
          </p>
        </>
      )}
    </div>
  );
}
