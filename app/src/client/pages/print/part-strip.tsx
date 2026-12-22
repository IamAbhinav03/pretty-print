import { PartThumb } from "@client/ui/part-thumb";
import { PixelIcon } from "@client/ui/pixel/icons";
import { colourOf } from "@shared/filaments";

import { AddTile } from "./drop-zone";
import type { Draft } from "./use-parts";

const SIZE = 64;

/** One small picture per part, in its colour; press one to show it above. More files go on the end. */
export function PartStrip({
  drafts,
  selected,
  over,
  disabled,
  onSelect,
  onBrowse,
}: {
  drafts: Draft[];
  selected: string;
  over: boolean;
  disabled?: boolean;
  onSelect: (key: string) => void;
  onBrowse: () => void;
}) {
  return (
    <div role="group" aria-label="Parts" className="-mx-1 flex items-center gap-2.5 overflow-x-auto px-1 pb-2 pt-2">
      {drafts.map((d) => {
        const on = d.key === selected;
        const uploading = !d.upload && !d.failed;
        return (
          <button
            key={d.key}
            type="button"
            disabled={disabled}
            aria-pressed={on}
            aria-label={`Show ${d.file.name}`}
            onClick={() => onSelect(d.key)}
            className={`pp-pop relative flex-none p-[3px] transition-transform duration-150 ${
              on ? "px bg-card [--px-b:2px] [--px-c:var(--color-text)] [--px-d:3px] [--px-dc:var(--color-text)]" : "hover:-translate-y-0.5"
            }`}
          >
            <PartThumb part={{ id: d.key, title: d.file.name, pictureUrl: d.picture, colourHex: colourOf(d.material, d.colourName)?.hex ?? null }} size={SIZE} className="bg-card" />
            {d.quantity > 1 && (
              <span className="tnum absolute -right-1.5 -top-1.5 z-[1] grid h-[18px] min-w-[18px] place-items-center bg-text px-1 text-[0.68rem] font-bold leading-none text-white">×{d.quantity}</span>
            )}
            {d.failed ? (
              <span className="absolute -left-1.5 -top-1.5 z-[1] grid size-[18px] place-items-center bg-back text-white" title="Did not upload">
                <PixelIcon name="warning" size={12} />
              </span>
            ) : uploading ? (
              <span aria-hidden className="absolute inset-x-1.5 bottom-1.5 h-[4px] overflow-hidden bg-[#e3e1ec]">
                <span className="block h-full bg-link transition-[width] duration-200" style={{ width: `${Math.round(d.fraction * 100)}%` }} />
              </span>
            ) : null}
          </button>
        );
      })}
      <AddTile over={over} disabled={disabled} size={SIZE + 6} onBrowse={onBrowse} />
    </div>
  );
}
