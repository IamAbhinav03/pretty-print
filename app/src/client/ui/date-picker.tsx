import { Popover } from "radix-ui";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { Button, IconButton } from "./button";
import { addDays, addMonths, clampDay, isDay, longDay, monthGrid, monthKey, monthName, spokenDay, today, toDate, weekStart, WEEKDAYS, type Day } from "./date-logic";
import { Field, boxClass } from "./fields";
import { PixelIcon } from "./pixel/icons";

/*
 * A date field in the site's own hand: an inked box like the selects, and a
 * calendar on an inked card. The chosen day gets a yellow marker blob, today
 * a dotted ring; with `range`, the days between its ends are washed yellow so
 * a From and a To read as one stretch. Days are "YYYY-MM-DD" text in this
 * computer's time zone (see date-logic.ts).
 */

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-link focus-visible:ring-offset-2 focus-visible:ring-offset-card";

type Props = {
  label: string;
  hideLabel?: boolean;
  value: Day | null;
  onChange: (day: Day | null) => void;
  /** Shown faint when nothing is picked, e.g. the first day there is anything for. */
  placeholder?: ReactNode;
  min?: Day | null;
  max?: Day | null;
  /** The stretch this end belongs to, to wash the days between. */
  range?: { from: Day | null; to: Day | null };
  /** A Clear button under the calendar (on by default). */
  clearable?: boolean;
  hint?: ReactNode;
  error?: string | null;
  disabled?: boolean;
  size?: "s" | "m";
  className?: string;
};

export function DatePicker({ label, hideLabel, value, onChange, placeholder = "Pick a day", min, max, range, clearable = true, hint, error, disabled, size = "m", className = "" }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const pick = (day: Day | null) => {
    onChange(day);
    setOpen(false);
  };
  return (
    <Field label={label} hideLabel={hideLabel} hint={hint} error={error} htmlFor={id} className={className}>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger asChild disabled={disabled}>
          <button
            id={id}
            type="button"
            aria-invalid={Boolean(error) || undefined}
            aria-label={`${label}: ${value ? spokenDay(value) : "not picked"}`}
            className={`${boxClass(Boolean(error), disabled)} flex ${size === "s" ? "h-9" : "h-10"} items-center gap-2 px-3 text-left ${disabled ? "" : "cursor-pointer"} data-[state=open]:[--px-d:4px] data-[state=open]:[--px-dc:var(--color-link)]`}
          >
            <PixelIcon name="calendar" size={15} className={value ? "text-text" : "text-quiet"} />
            <span className={`tnum min-w-0 flex-1 truncate ${value ? "" : "text-faint"}`}>{value ? longDay(value) : placeholder}</span>
            <PixelIcon name="down" size={12} className="text-quiet" />
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="start"
            sideOffset={8}
            collisionPadding={12}
            aria-label={`${label}: pick a day`}
            // Open on the chosen day (or today), so the arrow keys work at once.
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              (e.currentTarget as HTMLElement | null)?.querySelector<HTMLButtonElement>('[data-day][tabindex="0"]')?.focus();
            }}
            className="px px-card z-[60] w-[19rem] p-3 outline-none [--px-c:var(--color-ink)] [--px-d:4px] [--px-dc:var(--color-ink)] motion-safe:animate-[px-rise_140ms_ease-out]"
          >
            <Calendar value={value} min={min} max={max} range={range} onPick={pick} />
            <div className="mt-2.5 flex items-center justify-between gap-2 border-t-2 border-dashed border-rule pt-2.5">
              <Button size="s" kind="ghost" icon="calendar" onClick={() => pick(clampDay(today(), min, max))} disabled={Boolean((min && today() < min) || (max && today() > max))}>
                Today
              </Button>
              {clearable && value && (
                <Button size="s" kind="ghost" icon="x" onClick={() => pick(null)}>
                  Clear
                </Button>
              )}
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </Field>
  );
}

/** The month (or, from its title, the months of a year), with keys: arrows, PageUp/PageDown, Home/End, Enter. */
export function Calendar({ value, min, max, range, onPick }: { value: Day | null; min?: Day | null; max?: Day | null; range?: { from: Day | null; to: Day | null }; onPick: (day: Day) => void }) {
  const now = today();
  const [focus, setFocus] = useState<Day>(() => clampDay(value ?? now, min, max));
  const [view, setView] = useState<"days" | "months">("days");
  const grid = useMemo(() => monthGrid(focus), [focus]);
  const gridRef = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  // Keep the keyboard on the day it moved to (not on first open: Radix puts focus in the card).
  useEffect(() => {
    if (!moved.current || view !== "days") return;
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${focus}"]`)?.focus();
  }, [focus, view]);

  const off = (day: Day) => Boolean((min && day < min) || (max && day > max));
  const go = (day: Day) => {
    moved.current = true;
    setFocus(clampDay(day, min, max));
  };

  const onKey = (e: KeyboardEvent) => {
    const step: Record<string, () => Day> = {
      ArrowLeft: () => addDays(focus, -1),
      ArrowRight: () => addDays(focus, 1),
      ArrowUp: () => addDays(focus, -7),
      ArrowDown: () => addDays(focus, 7),
      PageUp: () => addMonths(focus, e.shiftKey ? -12 : -1),
      PageDown: () => addMonths(focus, e.shiftKey ? 12 : 1),
      Home: () => weekStart(focus),
      End: () => addDays(weekStart(focus), 6),
    };
    const next = step[e.key];
    if (next) {
      e.preventDefault();
      go(next());
    }
  };

  const year = toDate(focus).getFullYear();
  const lastMonth = addMonths(`${monthKey(focus)}-01`, -1);
  const nextMonth = addMonths(`${monthKey(focus)}-01`, 1);
  const canBack = view === "days" ? !min || monthKey(lastMonth) >= monthKey(min) : !min || year - 1 >= Number(min.slice(0, 4));
  const canOn = view === "days" ? !max || monthKey(nextMonth) <= monthKey(max) : !max || year + 1 <= Number(max.slice(0, 4));

  const lo = range?.from && range?.to ? (range.from < range.to ? range.from : range.to) : null;
  const hi = range?.from && range?.to ? (range.from < range.to ? range.to : range.from) : null;

  return (
    <div>
      <div className="mb-2 flex items-center gap-1">
        <IconButton size="s" icon="left" label={view === "days" ? "Month before" : "Year before"} disabled={!canBack} onClick={() => go(view === "days" ? addMonths(focus, -1) : addMonths(focus, -12))} />
        <button
          type="button"
          onClick={() => setView(view === "days" ? "months" : "days")}
          aria-label={view === "days" ? `${monthName(focus)} ${year}: pick a month` : `${year}: back to the days`}
          className={`swipe flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-sm border-0 bg-transparent px-2 py-1 font-hand text-[1.25rem] leading-none text-text ${FOCUS}`}
        >
          {view === "days" ? `${monthName(focus)} ${year}` : year}
          <PixelIcon name={view === "days" ? "down" : "up"} size={11} className="text-quiet" />
        </button>
        <IconButton size="s" icon="right" label={view === "days" ? "Month after" : "Year after"} disabled={!canOn} onClick={() => go(view === "days" ? addMonths(focus, 1) : addMonths(focus, 12))} />
      </div>

      {view === "months" ? (
        <div className="grid grid-cols-3 gap-1.5" role="grid" aria-label={`Months of ${year}`}>
          {Array.from({ length: 12 }, (_, m) => {
            const first = `${year}-${String(m + 1).padStart(2, "0")}-01`;
            const key = monthKey(first);
            const disabled = Boolean((min && key < monthKey(min)) || (max && key > monthKey(max)));
            const chosen = value ? monthKey(value) === key : false;
            const here = monthKey(focus) === key;
            return (
              <button
                key={key}
                type="button"
                disabled={disabled}
                onClick={() => {
                  setFocus(clampDay(`${key}-${String(Math.min(toDate(focus).getDate(), 28)).padStart(2, "0")}`, min, max));
                  setView("days");
                }}
                className={`h-10 cursor-pointer rounded-sm border-0 text-[0.9rem] ${FOCUS} disabled:cursor-not-allowed disabled:opacity-35 ${
                  chosen ? "px bg-flame font-semibold text-on-marker [--px-c:var(--color-ink)] [--px-r:6px]" : here ? "bg-flame-wash font-semibold text-text" : "swipe bg-transparent text-text"
                }`}
              >
                {monthName(first, "short")}
              </button>
            );
          })}
        </div>
      ) : (
        <div role="grid" aria-label={`${monthName(focus)} ${year}`} onKeyDown={onKey} ref={gridRef}>
          <div role="row" className="mb-1 grid grid-cols-7">
            {WEEKDAYS.map((w) => (
              <span key={w} role="columnheader" className="text-center text-[0.72rem] font-semibold uppercase tracking-[0.04em] text-faint">
                {w}
              </span>
            ))}
          </div>
          {Array.from({ length: 6 }, (_, row) => (
            <div role="row" key={row} className="grid grid-cols-7">
              {grid.slice(row * 7, row * 7 + 7).map((day) => {
                const inMonth = monthKey(day) === monthKey(focus);
                const chosen = day === value;
                const isToday = day === now;
                const between = lo && hi && day > lo && day < hi;
                const end = !chosen && (day === lo || day === hi);
                const disabled = off(day);
                return (
                  <div role="gridcell" key={day} aria-selected={chosen} className={`relative grid h-9 place-items-center ${between ? "bg-flame-wash" : ""}`}>
                    <button
                      type="button"
                      data-day={day}
                      tabIndex={day === focus ? 0 : -1}
                      disabled={disabled}
                      aria-label={spokenDay(day)}
                      aria-current={isToday ? "date" : undefined}
                      onClick={() => onPick(day)}
                      onFocus={() => day !== focus && setFocus(day)}
                      className={`tnum relative grid size-8 cursor-pointer place-items-center rounded-sm border-0 text-[0.88rem] transition-transform ${FOCUS} disabled:cursor-not-allowed disabled:opacity-30 ${
                        chosen
                          ? "px -rotate-2 bg-flame font-bold text-on-marker [--px-c:var(--color-ink)] [--px-d:2px] [--px-dc:var(--color-ink)] [--px-r:6px]"
                          : end
                            ? "px bg-flame-wash font-semibold text-text [--px-c:var(--color-ink)] [--px-r:6px]"
                            : `swipe bg-transparent ${inMonth ? "text-text" : "text-faint"} hover:-rotate-2`
                      }`}
                    >
                      {toDate(day).getDate()}
                      {isToday && !chosen && <span aria-hidden className="pointer-events-none absolute inset-0.5 rounded-full border-2 border-dotted border-link" />}
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** A From and a To that read as one stretch: each washes the days between, and neither can pass the other. */
export function DateRange({
  from,
  to,
  onChange,
  min,
  max,
  fromPlaceholder,
  toPlaceholder,
  className = "",
}: {
  from: Day | null;
  to: Day | null;
  onChange: (next: { from: Day | null; to: Day | null }) => void;
  min?: Day | null;
  max?: Day | null;
  fromPlaceholder?: ReactNode;
  toPlaceholder?: ReactNode;
  className?: string;
}) {
  const range = { from, to };
  return (
    <div className={`flex flex-wrap items-end gap-2.5 ${className}`}>
      <DatePicker label="From" className="w-[10.5rem]" value={from} min={min} max={to ?? max} range={range} placeholder={fromPlaceholder} onChange={(day) => onChange({ from: day, to })} />
      <DatePicker label="To" className="w-[10.5rem]" value={to} min={from ?? min} max={max} range={range} placeholder={toPlaceholder} onChange={(day) => onChange({ from, to: day })} />
    </div>
  );
}

export { isDay };
