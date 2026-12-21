"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";

export type SegmentOption = string | { value: string; label: string; disabled?: boolean };

function normalise(option: SegmentOption) {
  return typeof option === "string" ? { value: option, label: option, disabled: false } : { disabled: false, ...option };
}

/**
 * A row of pill options, one chosen. A radio group to assistive tech, with
 * arrow keys moving the choice. Chosen is cherry-dk with cream; hover is sun.
 * Works controlled (`value` + `onChange`) or not (`defaultValue`), and with a
 * `name` it submits in a form through a hidden input.
 */
export function Segmented({
  options,
  value,
  defaultValue,
  onChange,
  name,
  ariaLabel,
  mono = true,
  className = "",
}: {
  options: SegmentOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  name?: string;
  ariaLabel: string;
  mono?: boolean;
  className?: string;
}) {
  const items = options.map(normalise);
  const [inner, setInner] = useState(defaultValue ?? items[0]?.value ?? "");
  const current = value ?? inner;
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const id = useId();

  const choose = (next: string) => {
    if (value === undefined) setInner(next);
    onChange?.(next);
  };

  const onKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    for (let i = 1; i <= items.length; i += 1) {
      const nextIndex = (index + step * i + items.length) % items.length;
      if (!items[nextIndex].disabled) {
        choose(items[nextIndex].value);
        refs.current[nextIndex]?.focus();
        return;
      }
    }
  };

  return (
    <div role="radiogroup" aria-label={ariaLabel} className={`flex flex-wrap gap-[6px] ${className}`}>
      {name && <input type="hidden" name={name} value={current} />}
      {items.map((item, index) => {
        const active = item.value === current;
        return (
          <button
            key={item.value}
            id={`${id}-${index}`}
            ref={(node) => {
              refs.current[index] = node;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active || (!items.some((i) => i.value === current) && index === 0) ? 0 : -1}
            disabled={item.disabled}
            onClick={() => choose(item.value)}
            onKeyDown={(event) => onKey(event, index)}
            className={`min-w-[64px] flex-1 rounded-chip border-[3px] border-ink px-[12px] py-[9px] text-[13px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
              mono ? "font-mono uppercase tracking-[0.06em]" : ""
            } ${active ? "bg-cherry-dk text-cream" : "bg-porcelain text-ink hover:bg-sun"}`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
