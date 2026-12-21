"use client";

import { useRef, useState } from "react";
import { Button, Panel, Segmented } from "@/components/ui";
import { ModelPreview, type ModelMeasurement } from "@/components/viewer/model-preview";
import {
  OrientPanel,
  PaintPanel,
  PlateViewer,
  type PaintBrush,
  type PlateModel,
  type PlateTool,
  type PlateViewerHandle,
  type SupportPaint,
} from "@/components/viewer/plate-viewer";
import { IDENTITY_QUAT } from "@/lib/geometry/placement";
import type { PrinterId } from "@/lib/geometry/printers";
import type { ModelFormat, Quat, Vec2 } from "@/lib/geometry/types";

const SAMPLES: { value: string; label: string; format: ModelFormat; colour: string }[] = [
  { value: "l-bracket.stl", label: "Bracket", format: "stl", colour: "#e4322f" },
  { value: "hook.stl", label: "Hook", format: "stl", colour: "#14b3ae" },
  { value: "prism.stl", label: "Prism", format: "stl", colour: "#f5b227" },
  { value: "pedestal.3mf", label: "3MF", format: "3mf", colour: "#35b073" },
];

const START: PlateModel[] = SAMPLES.map((sample) => ({
  id: `job-${sample.value}`,
  url: `/dev-models/${sample.value}`,
  format: sample.format,
  colour: sample.colour,
  label: sample.label,
  rotation: IDENTITY_QUAT,
}));

export function ViewerDev() {
  const [sample, setSample] = useState(SAMPLES[0].value);
  const [measured, setMeasured] = useState<ModelMeasurement | null>(null);
  const chosen = SAMPLES.find((s) => s.value === sample) ?? SAMPLES[0];

  const [printer, setPrinter] = useState<PrinterId>("P2S");
  const [models, setModels] = useState<PlateModel[]>(START);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tool, setTool] = useState<PlateTool>("select");
  const [brush, setBrush] = useState<PaintBrush>("enforce");
  const [radius, setRadius] = useState(3);
  const [dump, setDump] = useState("");
  const plate = useRef<PlateViewerHandle>(null);

  const selected = models.find((m) => m.id === selectedId) ?? null;
  const update = (id: string, patch: Partial<PlateModel>) =>
    setModels((list) => list.map((m) => (m.id === id ? { ...m, ...patch } : m)));

  return (
    <div className="flex flex-col gap-[28px]">
      <Panel
        tone="aqua"
        title="ModelPreview"
        padded={false}
        actions={<Segmented ariaLabel="Sample model" value={sample} onChange={setSample} options={SAMPLES} />}
      >
        <ModelPreview
          key={sample}
          url={`/dev-models/${chosen.value}`}
          format={chosen.format}
          colour={chosen.colour}
          fileName={chosen.label}
          height={380}
          onMeasured={setMeasured}
        />
        <p className="m-0 border-t-[3px] border-ink bg-cream-2 px-[16px] py-[12px] font-mono text-[12.5px] font-bold uppercase tracking-[0.06em] text-ink-2">
          onMeasured:{" "}
          {measured
            ? `${measured.size.x.toFixed(1)} × ${measured.size.y.toFixed(1)} × ${measured.size.z.toFixed(1)} mm · ${measured.triangles} triangles`
            : "waiting"}
        </p>
      </Panel>

      <div className="grid items-start gap-[22px] lg:grid-cols-[minmax(0,1.6fr)_minmax(280px,1fr)]">
        <Panel
          tone="sun"
          title="PlateViewer"
          padded={false}
          actions={
            <Segmented
              ariaLabel="Printer"
              value={printer}
              onChange={(value) => setPrinter(value as PrinterId)}
              options={["P2S", "H2C"]}
            />
          }
        >
          <PlateViewer
            ref={plate}
            printer={printer}
            models={models}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onChange={(id, change) => update(id, { rotation: change.rotation, position: change.position })}
            onPaintChange={(id, paint: SupportPaint) => update(id, { paint })}
            onArrange={(positions: Record<string, Vec2>) =>
              setModels((list) => list.map((m) => (positions[m.id] && !m.position ? { ...m, position: positions[m.id] } : m)))
            }
            tool={tool}
            brush={brush}
            brushRadius={radius}
            height={560}
          />
        </Panel>

        <div className="flex flex-col gap-[22px]">
          <Panel tone="cream" title="Orient">
            <OrientPanel
              rotation={selected?.rotation ?? null}
              label={selected?.label}
              tool={tool}
              onToolChange={setTool}
              onRotationChange={(rotation: Quat) => selected && update(selected.id, { rotation })}
              onAutoOrient={() => selected && plate.current?.autoOrient(selected.id)}
            />
          </Panel>
          {tool === "paint" && (
            <Panel tone="mint" title="Support paint">
              <PaintPanel
                brush={brush}
                onBrushChange={setBrush}
                radius={radius}
                onRadiusChange={setRadius}
                counts={selected ? { enforce: selected.paint?.enforce.length ?? 0, block: selected.paint?.block.length ?? 0 } : undefined}
                onClear={selected ? () => plate.current?.clearPaint(selected.id) : undefined}
                disabled={!selected}
              />
            </Panel>
          )}
          <Panel tone="chrome" title="Handle">
            <div className="flex flex-wrap gap-[8px]">
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  setDump(
                    JSON.stringify(
                      plate.current?.getObjects().map((o) => ({
                        ...o,
                        matrix: o.matrix?.map((n) => Math.round(n * 1000) / 1000),
                        paint: { enforce: o.paint.enforce.length, block: o.paint.block.length },
                      })),
                      null,
                      1,
                    ),
                  )
                }
              >
                getObjects()
              </Button>
              <Button
                variant="quiet"
                size="sm"
                onClick={() => setModels((list) => list.map((m) => ({ ...m, position: undefined })))}
              >
                Re-arrange
              </Button>
            </div>
            {dump && (
              <pre className="mt-[12px] max-h-[260px] overflow-auto rounded-card border-[3px] border-ink bg-porcelain p-[10px] font-mono text-[11.5px] leading-[1.4] text-ink">
                {dump}
              </pre>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
