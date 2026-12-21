"use client";

import { useMemo, useState, type RefObject } from "react";

import { RejectDialog } from "@/components/reject-dialog";
import { Button, Chip, Panel, Segmented } from "@/components/ui";
import { OrientPanel, PaintPanel, PlateViewer, type PlateModel, type PlateTool, type PlateViewerHandle } from "@/components/viewer/plate-viewer";
import type { PaintBrush } from "@/lib/geometry/paint";
import { formatGrams, formatSize } from "@/lib/format";
import { materialById } from "@/lib/materials";

import type { Pose, WizardJob, WizardPrinter } from "./plate-wizard";

const NEUTRAL = "#d9d4c7";

/**
 * Step 1: every picked print on the chosen printer's bed. Click one to
 * select it, then rotate, lay a face flat or paint supports; the list on the
 * right sets copies and sends a print back without leaving the plate.
 */
export function InspectStep({
  viewerRef,
  jobs,
  printers,
  printer,
  onPrinterChange,
  poses,
  onPose,
  copies,
  onCopies,
  onRejected,
}: {
  viewerRef: RefObject<PlateViewerHandle | null>;
  jobs: WizardJob[];
  printers: WizardPrinter[];
  printer: WizardPrinter;
  onPrinterChange: (id: number) => void;
  poses: Record<number, Pose>;
  onPose: (id: number, pose: Partial<Pose>) => void;
  copies: Record<number, number>;
  onCopies: (id: number, n: number) => void;
  onRejected: (ids: number[]) => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(jobs.length === 1 ? String(jobs[0]!.id) : null);
  const [tool, setTool] = useState<PlateTool>("select");
  const [brush, setBrush] = useState<PaintBrush>("enforce");
  const [radius, setRadius] = useState(4);
  const [rejecting, setRejecting] = useState<WizardJob | null>(null);

  const models: PlateModel[] = useMemo(
    () =>
      jobs.map((j) => {
        const pose = poses[j.id]!;
        return {
          id: String(j.id),
          jobId: String(j.id),
          url: `/api/jobs/${j.id}/mesh`,
          format: "stl",
          colour: j.colourHex && j.colourName !== "Any colour" ? j.colourHex : NEUTRAL,
          label: j.title,
          rotation: pose.rotation,
          position: pose.position,
          paint: pose.paint,
        };
      }),
    [jobs, poses],
  );

  const selected = jobs.find((j) => String(j.id) === selectedId) ?? null;
  const selectedPose = selected ? poses[selected.id] : null;

  return (
    <div className="grid items-start gap-[20px] xl:grid-cols-[minmax(0,1fr)_380px]">
      <Panel
        tone="aqua"
        title={`The ${printer.name} bed`}
        padded={false}
        actions={
          printers.length > 1 ? (
            <Segmented
              ariaLabel="Printer"
              options={printers.map((p) => ({ value: String(p.id), label: p.name }))}
              value={String(printer.id)}
              onChange={(v) => onPrinterChange(Number(v))}
            />
          ) : undefined
        }
      >
        <PlateViewer
          ref={viewerRef}
          printer={printer.bed}
          models={models}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onChange={(id, change) => onPose(Number(id), { rotation: change.rotation, position: change.position })}
          onPaintChange={(id, paint) => onPose(Number(id), { paint })}
          onArrange={(positions) => {
            for (const [id, position] of Object.entries(positions)) onPose(Number(id), { position });
          }}
          tool={tool}
          brush={brush}
          brushRadius={radius}
          height={600}
        />
      </Panel>

      <div className="flex flex-col gap-[16px]">
        <Panel tone="sun" title={selected ? selected.title : "Pick a print"} shadow="md">
          {selected ? (
            tool === "paint" ? (
              <>
                <OrientPanel
                  rotation={selectedPose!.rotation}
                  label={selected.title}
                  tool={tool}
                  onToolChange={setTool}
                  onRotationChange={(rotation) => onPose(selected.id, { rotation })}
                  onAutoOrient={() => viewerRef.current?.autoOrient(String(selected.id))}
                  className="mb-[16px]"
                />
                <PaintPanel
                  brush={brush}
                  onBrushChange={setBrush}
                  radius={radius}
                  onRadiusChange={setRadius}
                  counts={{ enforce: selectedPose!.paint.enforce.length, block: selectedPose!.paint.block.length }}
                  onClear={() => viewerRef.current?.clearPaint(String(selected.id))}
                />
              </>
            ) : (
              <OrientPanel
                rotation={selectedPose!.rotation}
                label={selected.title}
                tool={tool}
                onToolChange={setTool}
                onRotationChange={(rotation) => onPose(selected.id, { rotation })}
                onAutoOrient={() => viewerRef.current?.autoOrient(String(selected.id))}
              />
            )
          ) : (
            <p className="m-0 text-[15px] leading-[1.5] text-ink-2">
              Click a model on the bed, or one in the list below, to orient it or paint its supports.
            </p>
          )}
        </Panel>

        <Panel tone="cream" title="On this plate" padded={false} shadow="md">
          <ul className="m-0 list-none p-0">
            {jobs.map((job) => {
              const on = String(job.id) === selectedId;
              const pose = poses[job.id]!;
              const paintCount = pose.paint.enforce.length + pose.paint.block.length;
              const asked = materialById(job.material).label;
              return (
                <li key={job.id} className={`border-b-2 border-dashed border-rule px-[16px] py-[12px] last:border-b-0 ${on ? "bg-sun-wash" : ""}`}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(String(job.id))}
                    aria-pressed={on}
                    className="block w-full cursor-pointer border-0 bg-transparent p-0 text-left text-ink"
                  >
                    <span className="font-mono text-[12px] font-bold tracking-[0.08em] text-ink-3">{job.ref}</span>{" "}
                    <span className="font-display text-[17px]">{job.title}</span>
                    <span className="mt-[6px] flex flex-wrap gap-[5px]">
                      <Chip tone="porcelain">{asked}</Chip>
                      <Chip tone="porcelain" dot={job.colourHex ?? undefined}>
                        {job.colourName ?? "Any colour"}
                      </Chip>
                      <Chip tone="porcelain">{formatGrams(job.grams)}</Chip>
                      <Chip tone="porcelain">{formatSize(job.size)}</Chip>
                      {paintCount > 0 && <Chip tone="sunWash">Painted</Chip>}
                    </span>
                    {job.purpose && <span className="mt-[6px] line-clamp-2 block text-[13.5px] text-ink-2">“{job.purpose}” — {job.owner}</span>}
                  </button>
                  <div className="mt-[10px] flex flex-wrap items-center gap-[10px]">
                    <label className="flex items-center gap-[8px] font-mono text-[12px] font-bold uppercase tracking-[0.06em] text-ink-2">
                      Copies
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={copies[job.id] ?? 1}
                        onChange={(e) => onCopies(job.id, Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                        className="w-[64px] rounded-card border-2 border-ink bg-porcelain px-[8px] py-[4px] font-mono text-[14px] text-ink"
                      />
                    </label>
                    {copies[job.id] !== job.quantity && (
                      <span className="text-[12.5px] text-ink-3">asked for {job.quantity}</span>
                    )}
                    <Button variant="quiet" size="sm" className="ml-auto" onClick={() => setRejecting(job)}>
                      Send back
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Panel>
        <p className="m-0 text-[13.5px] leading-[1.45] text-ink-3">
          Copies are laid out by the slicer next to each other. Painted supports only print when the next step uses Auto,
          Tree or Painted only supports.
        </p>
      </div>

      <RejectDialog
        open={rejecting != null}
        onClose={() => setRejecting(null)}
        jobs={rejecting ? [rejecting] : []}
        onRejected={() => {
          if (!rejecting) return;
          if (selectedId === String(rejecting.id)) setSelectedId(null);
          onRejected([rejecting.id]);
        }}
      />
    </div>
  );
}
