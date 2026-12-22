import { useEffect } from "react";

import { weigh } from "@client/lib/api";
import { Button, IconButton } from "@client/ui/button";
import { NumberField } from "@client/ui/fields";
import { PartThumb } from "@client/ui/part-thumb";
import { PixelIcon } from "@client/ui/pixel/icons";
import { ColourSelect, Select } from "@client/ui/select";
import { FILAMENTS, colourOf, filamentById } from "@shared/filaments";
import { formatBytes, formatGrams, formatSize } from "@shared/format";

import { UNPICKED, useLocalPicture } from "./use-picture";
import type { Draft, DraftChange } from "./use-parts";

const MATERIALS = FILAMENTS.map((f) => ({ value: f.id, label: f.label, hint: f.hint }));

/** One file in the new print: its picture, how many, and what to print it in. */
export function PartRow({
  draft,
  locked,
  onChange,
  onRemove,
  onRetry,
}: {
  draft: Draft;
  locked: boolean;
  onChange: (change: DraftChange) => void;
  onRemove: () => void;
  onRetry: () => void;
}) {
  const { file, upload, failed, material, colourName, weight } = draft;
  const colour = colourOf(material, colourName);
  const { picture, broken } = useLocalPicture(draft.url, draft.format, colour?.hex ?? UNPICKED, (size) => onChange({ size }));
  const uploading = !upload && !failed;

  // Weigh it once it is up and a material is picked; again if the material changes.
  useEffect(() => {
    if (!upload || !material || weight?.material === material) return;
    const stop = new AbortController();
    weigh(upload.id, material, stop.signal).then(
      (w) => !stop.signal.aborted && onChange({ weight: { material, grams: w.grams, size: w.size } }),
      () => !stop.signal.aborted && onChange({ weight: { material, grams: null, size: null } }),
    );
    return () => stop.abort();
    // onChange is a new function every render; asking again for that would loop.
  }, [upload, material, weight?.material]);

  return (
    <li className="@container flex gap-3.5 py-4 first:pt-0 last:pb-0" aria-label={file.name}>
      <PartThumb part={{ id: draft.key, title: file.name, pictureUrl: picture, colourHex: colour?.hex ?? null }} size={64} className="bg-card" />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold leading-snug" title={file.name}>
              {file.name}
            </div>
            <div className="mt-1 text-[0.84rem] text-quiet" aria-live="polite">
              {failed ? (
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium text-back-deep">
                  <PixelIcon name="warning" size={12} />
                  {failed}
                  <Button kind="ghost" size="s" icon="refresh" onClick={onRetry} className="!min-h-7 !px-1.5">
                    Try again
                  </Button>
                </span>
              ) : uploading ? (
                <UploadBar fraction={draft.fraction} />
              ) : (
                <Facts draft={draft} broken={broken} />
              )}
            </div>
          </div>
          <IconButton icon="x" size="s" label={uploading ? `Stop uploading ${file.name}` : `Remove ${file.name}`} onClick={onRemove} disabled={locked} />
        </div>

        <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-start gap-3 @[30rem]:grid-cols-[7.5rem_minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <NumberField label="Copies" compact value={draft.quantity} min={1} max={50} onChange={(quantity) => onChange({ quantity })} />
          <Select
            label="Material"
            size="s"
            options={MATERIALS}
            value={material}
            placeholder="Pick one"
            disabled={locked}
            onChange={(m) => onChange({ material: m })}
          />
          <ColourSelect
            size="s"
            className="col-span-2 @[30rem]:col-span-1"
            colours={filamentById(material)?.colours ?? null}
            value={colourName}
            onChange={(c) => onChange({ colourName: c })}
          />
        </div>
        {draft.problem && (
          <p className="flex items-center gap-1.5 text-[0.84rem] font-medium text-back-deep">
            <PixelIcon name="warning" size={12} />
            {draft.problem}
          </p>
        )}
      </div>
    </li>
  );
}

/** Size and weight, once the file is up. */
function Facts({ draft, broken }: { draft: Draft; broken: string | null }) {
  const { material, weight } = draft;
  const size = weight?.size ?? draft.size;
  const weighing = material && weight?.material !== material;
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
      <span className="whitespace-nowrap font-mono text-[0.8rem]">
        {formatBytes(draft.file.size)}
        {size && <> · {formatSize(size)}</>}
      </span>
      {broken ? (
        <span className="inline-flex items-center gap-1.5 font-medium text-back-deep">
          <PixelIcon name="warning" size={12} />
          We could not read this model
        </span>
      ) : (
        <span className={`inline-flex items-center gap-1.5 ${weight?.grams != null && !weighing ? "text-text" : ""}`}>
          <PixelIcon name="weight" size={12} className="text-quiet" />
          {!material ? (
            <span className="text-faint">Pick a material to weigh it</span>
          ) : weighing ? (
            <>
              Weighing
              <Dots />
            </>
          ) : weight?.grams != null ? (
            <span>
              about <span className="font-mono text-[0.8rem] font-semibold">{formatGrams(weight.grams)}</span> each
            </span>
          ) : (
            "Weighed after you send it"
          )}
        </span>
      )}
    </span>
  );
}

/** The file going up, as ten blocks. */
function UploadBar({ fraction }: { fraction: number }) {
  const percent = Math.round(fraction * 100);
  const filled = Math.round(fraction * 10);
  return (
    <span className="flex items-center gap-2.5">
      <span className="flex w-full max-w-[11rem] gap-[2px]" role="progressbar" aria-label="Upload" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} className={`h-[6px] flex-1 ${i < filled ? "bg-link" : "bg-[#e3e1ec]"}`} />
        ))}
      </span>
      <span className="tnum whitespace-nowrap">Uploading {percent}%</span>
    </span>
  );
}

function Dots() {
  return (
    <span aria-hidden className="inline-flex gap-[2px]">
      {[0, 1, 2].map((i) => (
        <span key={i} className="size-[3px] bg-current motion-safe:animate-[px-blink_900ms_steps(2,end)_infinite]" style={{ animationDelay: `${i * 150}ms` }} />
      ))}
    </span>
  );
}
