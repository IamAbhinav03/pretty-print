"use client";

import { useRef, useState, type KeyboardEvent } from "react";

export type Swatch = { name: string; hex: string };

/** True when cream text would not read on this colour (used for the tick). */
function isLight(hex: string) {
  const h = hex.replace("#", "");
  if (h.length < 6) return true;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55;
}

/**
 * Filament colours as round swatches with their names under them. A radio
 * group (arrow keys move), the chosen one grows and wears a cherry ring and
 * a tick. Light swatches keep their edge thanks to the ink keyline.
 */
export function SwatchPicker({
  options,
  value,
  defaultValue,
  onChange,
  name,
  ariaLabel,
  className = "",
}: {
  options: Swatch[];
  value?: string;
  defaultValue?: string;
  onChange?: (name: string) => void;
  name?: string;
  ariaLabel: string;
  className?: string;
}) {
  const [inner, setInner] = useState(defaultValue ?? "");
  const current = value ?? inner;
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  const choose = (next: string) => {
    if (value === undefined) setInner(next);
    onChange?.(next);
  };

  const onKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (index + step + options.length) % options.length;
    choose(options[next].name);
    refs.current[next]?.focus();
  };

  const focusIndex = Math.max(0, options.findIndex((o) => o.name === current));

  return (
    <div role="radiogroup" aria-label={ariaLabel} className={`flex flex-wrap gap-[10px] ${className}`}>
      {name && <input type="hidden" name={name} value={current} />}
      {options.map((swatch, index) => {
        const active = swatch.name === current;
        return (
          <button
            key={swatch.name}
            ref={(node) => {
              refs.current[index] = node;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={`${swatch.name} filament`}
            tabIndex={index === focusIndex ? 0 : -1}
            onClick={() => choose(swatch.name)}
            onKeyDown={(event) => onKey(event, index)}
            className="flex w-[76px] flex-col items-center gap-[7px] rounded-card border-0 bg-transparent p-[4px]"
          >
            <span
              aria-hidden
              className={`flex h-[46px] w-[46px] items-center justify-center rounded-full border-[3px] border-ink text-[18px] font-bold transition-transform ${
                active ? "scale-110 ring-[4px] ring-cherry-dk ring-offset-2 ring-offset-cream" : ""
              } ${isLight(swatch.hex) ? "text-ink" : "text-cream"}`}
              style={{ background: swatch.hex }}
            >
              {active ? "✓" : ""}
            </span>
            <span
              className={`text-center font-mono text-[11px] font-bold uppercase leading-tight tracking-[0.04em] ${
                active ? "text-cherry-dk" : "text-ink-2"
              }`}
            >
              {swatch.name}
            </span>
          </button>
        );
      })}
    </div>
  );
}
