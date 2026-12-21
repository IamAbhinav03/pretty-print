"use client";

import { useEffect, useEffectEvent, useId, useState, type KeyboardEvent } from "react";
import { Button, Segmented } from "@/components/ui";
import { eulerDegToQuat, IDENTITY_QUAT, quatToEulerDeg } from "@/lib/geometry/placement";
import type { PaintBrush } from "@/lib/geometry/paint";
import type { Quat, Vec3 } from "@/lib/geometry/types";

export type PlateTool = "select" | "move" | "rotate" | "lay-flat" | "paint";

export const TOOL_INFO: Record<PlateTool, { label: string; key: string }> = {
  select: { label: "Select", key: "V" },
  move: { label: "Move", key: "G" },
  rotate: { label: "Rotate", key: "R" },
  "lay-flat": { label: "Lay flat", key: "F" },
  paint: { label: "Paint", key: "P" },
};

export const ALL_TOOLS: PlateTool[] = ["select", "move", "rotate", "lay-flat", "paint"];

function typingInto(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/** V / G / R / F / P switch tools (Esc goes back to Select), except while typing in a field. */
export function useToolShortcuts(onToolChange: (tool: PlateTool) => void, tools: PlateTool[] = ALL_TOOLS, enabled = true) {
  const change = useEffectEvent(onToolChange);
  const allowed = tools.join(",");
  useEffect(() => {
    if (!enabled) return;
    const list = allowed.split(",") as PlateTool[];
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || typingInto(event.target)) return;
      if (event.key === "Escape" && list.includes("select")) {
        change("select");
        return;
      }
      const tool = list.find((t) => TOOL_INFO[t].key === event.key.toUpperCase());
      if (tool) {
        event.preventDefault();
        change(tool);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [allowed, enabled]);
}

const LABEL = "font-mono text-[12px] font-bold uppercase tracking-[0.1em] text-ink-2";

/** Three degree boxes that commit on Enter or blur. Keyed by the rotation, so outside changes reset them. */
function DegreeInputs({ rotation, disabled, onCommit }: { rotation: Quat; disabled: boolean; onCommit: (degrees: Vec3) => void }) {
  const id = useId();
  const [draft, setDraft] = useState(() => quatToEulerDeg(rotation).map(String));
  const commit = () => {
    const values = draft.map((text) => Number(text.replace(",", ".")));
    if (values.some((n) => !Number.isFinite(n))) {
      setDraft(quatToEulerDeg(rotation).map(String));
      return;
    }
    const current = quatToEulerDeg(rotation);
    if (values.every((n, i) => Math.abs(n - current[i]) < 0.005)) return;
    onCommit(values as Vec3);
  };
  const onKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      commit();
    }
  };
  return (
    <div className="grid grid-cols-3 gap-[8px]">
      {(["X", "Y", "Z"] as const).map((axis, i) => (
        <div key={axis}>
          <label htmlFor={`${id}-${axis}`} className={`mb-[4px] block ${LABEL}`}>
            {axis} <span className="font-normal normal-case tracking-normal text-ink-3">deg</span>
          </label>
          <input
            id={`${id}-${axis}`}
            type="text"
            inputMode="decimal"
            disabled={disabled}
            value={draft[i]}
            onChange={(event) => setDraft((prev) => prev.map((v, j) => (j === i ? event.target.value : v)))}
            onBlur={commit}
            onKeyDown={onKey}
            className="w-full rounded-card border-[3px] border-ink bg-porcelain px-[10px] py-[8px] font-mono text-[15px] tabular-nums text-ink disabled:bg-cream-2 disabled:text-ink-3"
          />
        </div>
      ))}
    </div>
  );
}

export type OrientPanelProps = {
  /** The selected model's rotation, or null when nothing is selected. */
  rotation: Quat | null;
  /** The selected model's name, for the heading. */
  label?: string;
  tool: PlateTool;
  onToolChange: (tool: PlateTool) => void;
  /** A new rotation from the degree boxes or Reset. Keep the position; the viewer drops it to the plate. */
  onRotationChange: (rotation: Quat) => void;
  /** Auto-orient the selected model. The button is hidden without it. */
  onAutoOrient?: () => void;
  autoOrientBusy?: boolean;
  /** Which tools to offer. Default all five. */
  tools?: PlateTool[];
  /** Listen for V/G/R/F/P. Default true. */
  shortcuts?: boolean;
  className?: string;
};

/**
 * The orientation controls beside a PlateViewer: a tool switcher (with
 * keyboard shortcuts), X/Y/Z in degrees, and Lay flat / Reset / Auto-orient.
 */
export function OrientPanel({
  rotation,
  label,
  tool,
  onToolChange,
  onRotationChange,
  onAutoOrient,
  autoOrientBusy = false,
  tools = ALL_TOOLS,
  shortcuts = true,
  className = "",
}: OrientPanelProps) {
  useToolShortcuts(onToolChange, tools, shortcuts);
  const none = rotation === null;
  const current = rotation ?? IDENTITY_QUAT;
  const key = current.map((n) => n.toFixed(6)).join(",");

  return (
    <div className={`flex flex-col gap-[16px] ${className}`}>
      <div>
        <p className={`mb-[8px] ${LABEL}`}>Tool</p>
        <Segmented
          ariaLabel="Plate tool"
          value={tool}
          onChange={(value) => onToolChange(value as PlateTool)}
          options={tools.map((t) => ({ value: t, label: TOOL_INFO[t].label }))}
        />
        {shortcuts && (
          <p className="mt-[8px] font-mono text-[11.5px] uppercase tracking-[0.06em] text-ink-3">
            Keys: {tools.map((t) => `${TOOL_INFO[t].key} ${TOOL_INFO[t].label.toLowerCase()}`).join(" · ")} · Esc select
          </p>
        )}
      </div>

      <div>
        <p className={`mb-[8px] ${LABEL}`}>
          Rotation{label ? <span className="font-normal normal-case tracking-normal text-ink-3"> · {label}</span> : null}
        </p>
        {none ? (
          <p className="text-[14px] text-ink-3">Pick a model on the plate to turn it.</p>
        ) : (
          <DegreeInputs key={key} rotation={current} disabled={none} onCommit={(degrees) => onRotationChange(eulerDegToQuat(degrees))} />
        )}
      </div>

      <div className="flex flex-wrap gap-[8px]">
        <Button
          variant={tool === "lay-flat" ? "primary" : "ghost"}
          size="sm"
          disabled={none}
          aria-pressed={tool === "lay-flat"}
          onClick={() => onToolChange(tool === "lay-flat" ? "select" : "lay-flat")}
        >
          Lay flat (pick a face)
        </Button>
        <Button variant="ghost" size="sm" disabled={none} onClick={() => onRotationChange(IDENTITY_QUAT)}>
          Reset
        </Button>
        {onAutoOrient && (
          <Button variant="secondary" size="sm" disabled={none || autoOrientBusy} onClick={onAutoOrient}>
            {autoOrientBusy ? "Orienting…" : "Auto-orient"}
          </Button>
        )}
      </div>
    </div>
  );
}

export type PaintPanelProps = {
  brush: PaintBrush;
  onBrushChange: (brush: PaintBrush) => void;
  /** Brush radius, mm. */
  radius: number;
  onRadiusChange: (radius: number) => void;
  /** Painted triangle counts of the selected model. */
  counts?: { enforce: number; block: number };
  /** Wipe the selected model's paint. Hidden without it. */
  onClear?: () => void;
  disabled?: boolean;
  className?: string;
};

const BRUSHES: { value: PaintBrush; label: string }[] = [
  { value: "enforce", label: "Enforce" },
  { value: "block", label: "Block" },
  { value: "erase", label: "Erase" },
];

/** Support-paint brushes: enforce (mint), block (cherry), erase, with a radius slider. */
export function PaintPanel({ brush, onBrushChange, radius, onRadiusChange, counts, onClear, disabled = false, className = "" }: PaintPanelProps) {
  const id = useId();
  return (
    <div className={`flex flex-col gap-[14px] ${className}`}>
      <div>
        <p className={`mb-[8px] ${LABEL}`}>Support brush</p>
        <Segmented ariaLabel="Support brush" value={brush} onChange={(value) => onBrushChange(value as PaintBrush)} options={BRUSHES} />
      </div>
      <div>
        <label htmlFor={`${id}-radius`} className={`mb-[6px] flex justify-between ${LABEL}`}>
          <span>Brush size</span>
          <span className="tabular-nums text-ink">{radius} mm</span>
        </label>
        <input
          id={`${id}-radius`}
          type="range"
          min={1}
          max={20}
          step={0.5}
          value={radius}
          disabled={disabled}
          onChange={(event) => onRadiusChange(Number(event.target.value))}
          className="w-full accent-[var(--color-cherry-dk)]"
        />
      </div>
      <div className="flex flex-wrap items-center gap-[8px] font-mono text-[12px] font-bold uppercase tracking-[0.06em]">
        <span className="inline-flex items-center gap-[6px] rounded-chip border-[2px] border-ink bg-mint-wash px-[10px] py-[4px] text-ink">
          <span aria-hidden className="inline-block size-[10px] rounded-full border-[2px] border-ink bg-mint" />
          Enforce {counts?.enforce ?? 0}
        </span>
        <span className="inline-flex items-center gap-[6px] rounded-chip border-[2px] border-ink bg-cherry-wash px-[10px] py-[4px] text-ink">
          <span aria-hidden className="inline-block size-[10px] rounded-full border-[2px] border-ink bg-cherry" />
          Block {counts?.block ?? 0}
        </span>
        {onClear && (
          <Button variant="quiet" size="sm" disabled={disabled || !counts || counts.enforce + counts.block === 0} onClick={onClear}>
            Clear paint
          </Button>
        )}
      </div>
      <p className="text-[13.5px] leading-[1.5] text-ink-3">
        Paint where supports must go, or must not. Blockers win over enforcers. Painted supports only print when the support type is manual or auto.
      </p>
    </div>
  );
}
