import { Popover } from "radix-ui";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactElement, type ReactNode } from "react";

import { MAX_STOPS, MIN_STOPS, colourLabel, gradientCss } from "@shared/profile-colours";

import { Button } from "./button";
import { addStop, fromHsv, readTypedHex, removeStop, startGradient, toHsv, type Hsv } from "./colour-logic";
import { boxClass } from "./fields";
import { PixelIcon } from "./pixel/icons";
import { Swatch } from "./select";
import { Tabs } from "./tabs";

/*
 * The one colour picker: a saturation/brightness square and a hue strip you
 * drag (or move with the arrow keys; Shift moves further), a hex box, and the
 * caller's own colours to start from. Where allowed, a gradient of 2 to 4
 * stops, left to right, each picked the same way. Drawn in the site's ink,
 * not the browser's colour well.
 */

/** One colour ("#RRGGBB"), or a gradient's stops, left to right. */
export type ColourValue = string | string[];
export type ColourPreset = { hex: string; label: string };

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const HUES = "linear-gradient(90deg, #f00 0%, #ff0 16.66%, #0f0 33.33%, #0ff 50%, #00f 66.66%, #f0f 83.33%, #f00 100%)";
const THUMB = "pointer-events-none absolute size-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_2px_var(--color-ink),2px_2px_0_2px_var(--color-ink)]";
const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-link focus-visible:ring-offset-2 focus-visible:ring-offset-card";
const RING = "shadow-[0_0_0_2px_var(--color-card),0_0_0_4px_var(--color-ink)]";

/** The words for a colour value, for labels: "#1A2B3C", or "Gradient #… → #…". */
export const describeColour = (value: ColourValue) => (Array.isArray(value) ? colourLabel(value[0] ?? "", null, value) : value);

/** A drag across an element: the pointer's place in it, 0–1 each way, on press and while held. */
function useDrag(onMove: (x: number, y: number) => void) {
  const at = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onMove(clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1));
  };
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      e.currentTarget.focus();
      at(e);
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) at(e);
    },
  };
}

/**
 * The square and the strip for one colour. Hue is kept here, so dragging to
 * grey or black and back does not lose it.
 */
function HsvArea({ hex, onChange }: { hex: string; onChange: (hex: string) => void }) {
  const [hsv, setHsv] = useState<Hsv>(() => toHsv(hex));
  useEffect(() => {
    if (fromHsv(hsv) === hex) return;
    const c = toHsv(hex);
    setHsv((now) => ({ ...c, h: c.s === 0 || c.v === 0 ? now.h : c.h }));
    // Only a colour from outside (a preset, the hex box) moves the handles.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hex]);
  const set = (next: Hsv) => {
    setHsv(next);
    const made = fromHsv(next);
    if (made !== hex) onChange(made);
  };

  const square = useDrag((x, y) => set({ ...hsv, s: x, v: 1 - y }));
  const strip = useDrag((x) => set({ ...hsv, h: x * 360 }));

  const squareKeys = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 0.1 : 0.01;
    const move: Record<string, Partial<Hsv>> = {
      ArrowRight: { s: hsv.s + step },
      ArrowLeft: { s: hsv.s - step },
      ArrowUp: { v: hsv.v + step },
      ArrowDown: { v: hsv.v - step },
    };
    const m = move[e.key];
    if (!m) return;
    e.preventDefault();
    set({ h: hsv.h, s: clamp(m.s ?? hsv.s, 0, 1), v: clamp(m.v ?? hsv.v, 0, 1) });
  };
  const stripKeys = (e: KeyboardEvent) => {
    const step = e.shiftKey || e.key.startsWith("Page") ? 15 : 1;
    const by = { ArrowRight: step, ArrowUp: step, PageUp: step, ArrowLeft: -step, ArrowDown: -step, PageDown: -step }[e.key];
    if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      set({ ...hsv, h: e.key === "Home" ? 0 : 359 });
      return;
    }
    if (by === undefined) return;
    e.preventDefault();
    set({ ...hsv, h: clamp(hsv.h + by, 0, 359) });
  };

  const pct = (n: number) => Math.round(n * 100);
  return (
    <div className="flex flex-col gap-3">
      <div
        role="slider"
        tabIndex={0}
        aria-label="Saturation and brightness"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct(hsv.s)}
        aria-valuetext={`Saturation ${pct(hsv.s)}%, brightness ${pct(hsv.v)}%`}
        onKeyDown={squareKeys}
        {...square}
        className={`px relative h-36 w-full cursor-crosshair touch-none select-none [--px-c:var(--color-ink)] [--px-r:7px] ${FOCUS}`}
        style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hsv.h} 100% 50%))` }}
      >
        <span className={THUMB} style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: hex }} />
      </div>
      <div
        role="slider"
        tabIndex={0}
        aria-label="Hue"
        aria-valuemin={0}
        aria-valuemax={359}
        aria-valuenow={Math.round(hsv.h)}
        aria-valuetext={`Hue ${Math.round(hsv.h)}°`}
        onKeyDown={stripKeys}
        {...strip}
        className={`px relative h-4 w-full cursor-ew-resize touch-none select-none [--px-c:var(--color-ink)] [--px-r:5px] ${FOCUS}`}
        style={{ background: HUES }}
      >
        <span className={`${THUMB} top-1/2`} style={{ left: `${(hsv.h / 360) * 100}%`, background: `hsl(${hsv.h} 100% 50%)` }} />
      </div>
    </div>
  );
}

/** A hex code to type or paste: "#1a2b3c" or "1A2B3C", tidied to "#1A2B3C". Only whole codes are sent. */
function HexBox({ hex, onChange, label }: { hex: string; onChange: (hex: string) => void; label: string }) {
  const id = useId();
  const [text, setText] = useState(hex);
  const typed = readTypedHex(text);
  useEffect(() => {
    if (readTypedHex(text).hex !== hex) setText(hex);
    // Follow the colour when it changes elsewhere, not while it is being typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hex]);
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <div className={`${boxClass(Boolean(typed.error))} flex h-9 items-center gap-2 px-2.5`}>
        <Swatch hex={typed.hex ?? hex} size={16} />
        <input
          id={id}
          value={text}
          maxLength={9}
          spellCheck={false}
          autoComplete="off"
          placeholder="#1A2B3C"
          aria-invalid={Boolean(typed.error) || undefined}
          aria-describedby={typed.error ? `${id}-error` : undefined}
          onChange={(e) => {
            setText(e.target.value);
            const next = readTypedHex(e.target.value).hex;
            if (next && next !== hex) onChange(next);
          }}
          onBlur={() => setText(typed.hex ?? hex)}
          onKeyDown={(e) => {
            // Enter in a form's dialog would submit it with a half-typed code: tidy instead.
            if (e.key === "Enter" && !typed.hex) e.preventDefault();
          }}
          className="h-full min-w-0 flex-1 bg-transparent font-mono text-[0.9rem] uppercase tracking-wide outline-none placeholder:normal-case placeholder:text-faint"
        />
      </div>
      {typed.error && (
        <p id={`${id}-error`} className="m-0 flex items-center gap-1.5 text-[0.8rem] font-medium text-back-deep">
          <PixelIcon name="warning" size={12} />
          {typed.error}
        </p>
      )}
    </div>
  );
}

/** A gradient's stops on its own bar, left to right. Click one (or arrow along) to pick it. */
function StopBar({ stops, active, onActive }: { stops: string[]; active: number; onActive: (i: number) => void }) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const keys = (e: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (by === undefined) return;
    e.preventDefault();
    const next = (active + by + stops.length) % stops.length;
    onActive(next);
    refs.current[next]?.focus();
  };
  return (
    <div className="px-2.5">
      <div role="radiogroup" aria-label="Gradient stops" onKeyDown={keys} className="px relative h-7 [--px-c:var(--color-ink)] [--px-r:6px]" style={{ background: gradientCss(stops) }}>
        {stops.map((s, i) => {
          const on = i === active;
          return (
            <button
              key={i}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={`Stop ${i + 1} of ${stops.length}, ${s}`}
              title={s}
              tabIndex={on ? 0 : -1}
              onClick={() => onActive(i)}
              style={{ left: `${(i / (stops.length - 1)) * 100}%`, background: s }}
              className={`absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full border-2 border-ink transition-transform hover:scale-110 ${on ? `scale-110 ${RING}` : ""} ${FOCUS}`}
            />
          );
        })}
      </div>
    </div>
  );
}

/**
 * Pick a colour. Controlled: `value` is "#RRGGBB", or with `allowGradient`
 * maybe a list of 2–4 of them; `onChange` gets the same shape back, every
 * code upper case. `presets` are colours to start from (a palette).
 */
export function ColourPicker({
  value,
  onChange,
  presets,
  label = "Colour",
  allowGradient = false,
  className = "",
}: {
  value: ColourValue;
  onChange: (value: ColourValue) => void;
  presets?: ColourPreset[];
  label?: string;
  allowGradient?: boolean;
  className?: string;
}) {
  const stops = Array.isArray(value) && value.length > 0 ? value : null;
  const [active, setActive] = useState(0);
  const at = stops ? clamp(active, 0, stops.length - 1) : 0;
  const hex = stops ? stops[at]! : (value as string);
  const setHex = (next: string) => onChange(stops ? stops.map((s, i) => (i === at ? next : s)) : next);

  return (
    <div role="group" aria-label={label} className={`flex flex-col gap-3 ${className}`}>
      {allowGradient && (
        <Tabs
          size="s"
          label="Solid or gradient"
          value={stops ? "gradient" : "solid"}
          items={[
            { value: "solid", label: "Solid" },
            { value: "gradient", label: "Gradient" },
          ]}
          onChange={(mode) => {
            if (mode === "gradient" && !stops) {
              setActive(0);
              onChange(startGradient(hex));
            }
            if (mode === "solid" && stops) onChange(stops[at]!);
          }}
        />
      )}

      {stops && (
        <div className="flex flex-col gap-2">
          <StopBar stops={stops} active={at} onActive={setActive} />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[0.8rem] text-quiet">
              Stop {at + 1} of {stops.length}
            </span>
            <div className="flex items-center gap-1">
              <Button
                kind="ghost"
                size="s"
                icon="plus"
                disabled={stops.length >= MAX_STOPS}
                onClick={() => {
                  const made = addStop(stops, at);
                  onChange(made.stops);
                  setActive(made.index);
                }}
              >
                Add stop
              </Button>
              <Button
                kind="ghost"
                size="s"
                icon="minus"
                disabled={stops.length <= MIN_STOPS}
                onClick={() => {
                  const left = removeStop(stops, at);
                  onChange(left.stops);
                  setActive(left.index);
                }}
              >
                Remove
              </Button>
            </div>
          </div>
        </div>
      )}

      <HsvArea key={stops ? `stop-${at}` : "solid"} hex={hex} onChange={setHex} />
      <HexBox hex={hex} onChange={setHex} label={stops ? `Stop ${at + 1} as a hex code` : `${label} as a hex code`} />

      {presets && presets.length > 0 && (
        <div role="group" aria-label="Start from" className="flex flex-wrap gap-1.5">
          {presets.map((p) => {
            const on = p.hex.toUpperCase() === hex.toUpperCase();
            return (
              <button
                key={`${p.hex}-${p.label}`}
                type="button"
                aria-pressed={on}
                aria-label={p.label}
                title={p.label}
                onClick={() => setHex(p.hex.toUpperCase())}
                style={{ background: p.hex }}
                className={`size-[22px] flex-none cursor-pointer rounded-[52%_46%_50%_48%/48%_52%_46%_52%] shadow-[0_0_0_1.5px_var(--color-ink)] transition-transform hover:scale-110 ${on ? `scale-110 ${RING}` : ""} ${FOCUS}`}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

type PickerProps = Parameters<typeof ColourPicker>[0];

/**
 * The picker in a small sheet anchored to `children` (one button): it opens
 * on a click and closes on Escape or a click outside.
 */
export function ColourPopover({ children, align = "start", ...picker }: PickerProps & { children: ReactElement; align?: "start" | "center" | "end" }) {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>{children}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align={align}
          sideOffset={8}
          collisionPadding={12}
          aria-label={picker.label ?? "Colour"}
          className="px px-card z-[60] w-[17.5rem] p-3.5 outline-none [--px-c:var(--color-ink)] [--px-d:4px] [--px-dc:var(--color-ink)] motion-safe:animate-[px-rise_140ms_ease-out]"
        >
          <ColourPicker {...picker} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** A swatch button that opens the picker beside it. With `label` shown above it, like the other fields. */
export function ColourField({ hideLabel = true, hint, className = "", ...picker }: PickerProps & { hideLabel?: boolean; hint?: ReactNode }) {
  const label = picker.label ?? "Colour";
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {!hideLabel && <span className="text-[0.86rem] font-semibold text-text">{label}</span>}
      <ColourPopover {...picker}>
        <button
          type="button"
          aria-label={`${label}: ${describeColour(picker.value)}`}
          title={describeColour(picker.value)}
          className={`px px-ink px-press grid h-10 w-14 cursor-pointer place-items-center bg-card [--px-d:3px] hover:[--px-d:4px] data-[state=open]:[--px-dc:var(--color-link)] ${FOCUS}`}
        >
          <Swatch hex={picker.value} size={22} />
        </button>
      </ColourPopover>
      {hint && <p className="m-0 text-[0.84rem] leading-snug text-quiet">{hint}</p>}
    </div>
  );
}
