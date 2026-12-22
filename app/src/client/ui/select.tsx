import { Select as Base } from "radix-ui";
import { useId, type ReactNode } from "react";

import type { Colour } from "@shared/filaments";

import { Field, boxClass } from "./fields";
import { PixelIcon } from "./pixel/icons";

export type Option<T extends string = string> = {
  value: T;
  label: string;
  hint?: string;
  /** A picture before the label: a swatch, an icon. */
  lead?: ReactNode;
  disabled?: boolean;
};

/** The menu that drops down, shared by every select. */
function Menu({ children }: { children: ReactNode }) {
  return (
    <Base.Portal>
      <Base.Content
        position="popper"
        sideOffset={6}
        collisionPadding={12}
        className="px px-card z-[55] min-w-[var(--radix-select-trigger-width)] max-w-[min(92vw,24rem)] p-1 [--px-c:var(--color-text)] [--px-d:3px] [--px-dc:var(--color-text)] motion-safe:animate-[px-rise_140ms_ease-out]"
      >
        <Base.Viewport className="max-h-[min(22rem,var(--radix-select-content-available-height))]">{children}</Base.Viewport>
      </Base.Content>
    </Base.Portal>
  );
}

function Item({ value, label, hint, lead, disabled }: Option) {
  return (
    <Base.Item
      value={value}
      disabled={disabled}
      textValue={label}
      className="flex min-h-9 cursor-pointer select-none items-center gap-2.5 px-2.5 py-1.5 text-[0.92rem] outline-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-45 data-[highlighted]:bg-link-wash data-[state=checked]:font-semibold"
    >
      {lead}
      <span className="min-w-0 flex-1">
        <Base.ItemText>{label}</Base.ItemText>
        {hint && <span className="block text-[0.8rem] font-normal leading-snug text-quiet">{hint}</span>}
      </span>
      <Base.ItemIndicator>
        <PixelIcon name="check" size={12} />
      </Base.ItemIndicator>
    </Base.Item>
  );
}

/** Pick one. With `label` it is a form field; without, a bare control for toolbars. */
export function Select<T extends string>({
  label,
  hideLabel,
  options,
  value,
  onChange,
  placeholder = "Pick one",
  disabled,
  locked,
  error,
  hint,
  size = "m",
  className = "",
}: {
  label: string;
  hideLabel?: boolean;
  options: Option<T>[];
  value: T | null;
  onChange: (value: T) => void;
  placeholder?: string;
  disabled?: boolean;
  /** Why it cannot be used yet: shows a lock and this line inside the box. */
  locked?: string | null;
  error?: string | null;
  hint?: ReactNode;
  size?: "s" | "m";
  className?: string;
}) {
  const id = useId();
  const chosen = options.find((o) => o.value === value);
  const off = disabled || Boolean(locked);
  return (
    <Field label={label} hideLabel={hideLabel} hint={hint} error={error} htmlFor={id} className={className}>
      <Base.Root value={value ?? ""} onValueChange={(v) => onChange(v as T)} disabled={off}>
        <Base.Trigger
          id={id}
          aria-invalid={Boolean(error) || undefined}
          className={`${boxClass(Boolean(error), off)} flex ${size === "s" ? "h-9" : "h-10"} items-center gap-2 px-3 text-left ${off ? "" : "cursor-pointer"} data-[state=open]:[--px-b:2px] data-[state=open]:[--px-c:var(--color-link)]`}
        >
          {locked ? (
            <span className="flex min-w-0 flex-1 items-center gap-2 text-faint">
              <PixelIcon name="lock" size={12} />
              <span className="truncate">{locked}</span>
            </span>
          ) : (
            <>
              {chosen?.lead}
              <span className={`min-w-0 flex-1 truncate ${chosen ? "" : "text-faint"}`}>{chosen?.label ?? placeholder}</span>
              <PixelIcon name="down" size={12} className="text-quiet" />
            </>
          )}
        </Base.Trigger>
        <Menu>
          {options.map((o) => (
            <Item key={o.value} {...o} />
          ))}
        </Menu>
      </Base.Root>
    </Field>
  );
}

/** A colour dot. White and pale colours get an edge so they show on white. */
export function Swatch({ hex, size = 14, className = "" }: { hex: string | null | undefined; size?: number; className?: string }) {
  return (
    <span
      aria-hidden
      className={`px inline-block flex-none [--px-c:rgb(23_23_43/0.35)] ${className}`}
      style={{ width: size, height: size, background: hex ?? "repeating-linear-gradient(45deg,#dcd9e8 0 2px,#fff 2px 4px)" }}
    />
  );
}

/** Colours for one filament. Locked until a filament is picked. */
export function ColourSelect({
  colours,
  value,
  onChange,
  label = "Colour",
  hideLabel,
  error,
  size,
  className,
}: {
  /** Null until a filament is picked. */
  colours: Colour[] | null;
  value: string | null;
  onChange: (name: string) => void;
  label?: string;
  hideLabel?: boolean;
  error?: string | null;
  size?: "s" | "m";
  className?: string;
}) {
  return (
    <Select
      label={label}
      hideLabel={hideLabel}
      size={size}
      className={className}
      error={error}
      value={value}
      onChange={onChange}
      locked={colours ? null : "Pick a material first"}
      placeholder="Pick a colour"
      options={(colours ?? []).map((c) => ({ value: c.name, label: c.name, lead: <Swatch hex={c.hex} /> }))}
    />
  );
}
