import { useEffect, useRef, type MouseEvent } from "react";

import { Badge, Tag } from "@client/ui/badge";
import { useContextMenu, type MenuEntry } from "@client/ui/context-menu";
import { PartThumb, type Thumbable } from "@client/ui/part-thumb";
import { PixelIcon } from "@client/ui/pixel/icons";

export type ObjectRow = {
  id: string;
  /** The part's file name. */
  name: string;
  /** "J-7K3QX-2" */
  partCode: string;
  /** Copy number within the part. */
  n: number;
  /** A copy beyond what the job asked for (a reprint). */
  extra?: boolean;
  thumb: Thumbable;
};

/**
 * Every copy on this plate, one row each. Click picks one; shift, cmd or
 * ctrl adds to the pick. A row that cannot print says why, in words.
 */
export function ObjectList({
  rows,
  selected,
  problems,
  onPick,
  draw,
  menuFor,
}: {
  rows: ObjectRow[];
  selected: ReadonlySet<string>;
  /** Why a copy cannot print, in a word or two ("Touching"), by copy id. */
  problems: ReadonlyMap<string, string>;
  onPick: (id: string, adding: boolean) => void;
  draw?: (thumb: Thumbable) => void;
  /** The right-click menu for these copies. */
  menuFor?: (ids: string[]) => MenuEntry[];
}) {
  // Picked on the bed: bring its row into view.
  const list = useRef<HTMLUListElement>(null);
  const last = [...selected].at(-1);
  useEffect(() => {
    if (last) list.current?.querySelector(`[data-copy="${CSS.escape(last)}"]`)?.scrollIntoView({ block: "nearest" });
  }, [last]);

  return (
    <ul ref={list} aria-label="Objects on this plate" className="m-0 flex list-none flex-col p-0">
      {rows.map((row) => (
        <Row key={row.id} row={row} selected={selected} bad={problems.get(row.id)} onPick={onPick} draw={draw} menuFor={menuFor} />
      ))}
    </ul>
  );
}

function Row({
  row,
  selected,
  bad,
  onPick,
  draw,
  menuFor,
}: {
  row: ObjectRow;
  selected: ReadonlySet<string>;
  bad: string | undefined;
  onPick: (id: string, adding: boolean) => void;
  draw?: (thumb: Thumbable) => void;
  menuFor?: (ids: string[]) => MenuEntry[];
}) {
  const on = selected.has(row.id);
  // Right-clicked: this copy, or everything picked if it is one of them. A copy not picked yet gets picked.
  const menu = useContextMenu(() => (menuFor ? menuFor(on ? [...selected] : [row.id]) : []), {
    label: `${row.name}, copy ${row.n}`,
    off: !menuFor,
    onOpen: () => !on && onPick(row.id, false),
  });
  return (
    <li data-copy={row.id} className="border-b border-rule last:border-b-0">
      <button
        {...menu}
        type="button"
        aria-pressed={on}
        onClick={(e: MouseEvent) => onPick(row.id, e.shiftKey || e.metaKey || e.ctrlKey)}
        className={`relative flex w-full items-center gap-3 px-3 py-2 text-left transition-colors ${
          bad ? (on ? "bg-back-wash" : "bg-back-wash/60 hover:bg-back-wash") : on ? "bg-link-wash" : "hover:bg-well"
        }`}
      >
        {on && <span aria-hidden className={`absolute inset-y-0 left-0 w-[3px] ${bad ? "bg-back" : "bg-link"}`} />}
        <PartThumb part={row.thumb} size={40} draw={draw} className={on ? "bg-card" : ""} />
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-[0.9rem] font-semibold ${bad ? "text-back-deep" : "text-text"}`} title={row.name}>
            {row.name}
          </span>
          <span className="flex min-w-0 items-center gap-1.5 text-[0.78rem] text-quiet">
            <span className="truncate font-mono">
              {row.partCode} · copy {row.n}
            </span>
            {row.extra && (
              <span title="A copy beyond what the print asked for. It does not count towards the print.">
                <Tag tone="link">Extra</Tag>
              </span>
            )}
          </span>
        </span>
        {bad ? (
          <Badge tone="back" size="s">
            {bad}
          </Badge>
        ) : (
          on && <PixelIcon name="check" size={12} label="Picked" className="text-link" />
        )}
      </button>
    </li>
  );
}
