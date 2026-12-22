import { Select } from "radix-ui";
import { useId, type ReactNode } from "react";

import type { Colour } from "@shared/filaments";

import { Doodle, Swatch } from "./doodles";
import { Field } from "./fields";
import { Sheet } from "./sheet";

export type Option<T extends string = string> = {
  value: T;
  label: string;
  /** One plain line under the label. */
  hint?: string;
  /** A drawing before the label. */
  picture?: ReactNode;
  disabled?: boolean;
};

/** The paper that drops down. Shared by every dropdown on the site. */
export function DropPaper({ children, align = "start" }: { children: ReactNode; align?: "start" | "center" | "end" }) {
  return (
    <Select.Portal>
      <Select.Content position="popper" sideOffset={8} align={align} collisionPadding={12} className="pop-in z-50 min-w-[var(--radix-select-trigger-width)] max-w-[min(92vw,26rem)]">
        <Sheet radius={10} shadow={4} className="p-1.5">
          <Select.Viewport className="max-h-[min(24rem,var(--radix-select-content-available-height))] overflow-y-auto">{children}</Select.Viewport>
        </Sheet>
      </Select.Content>
    </Select.Portal>
  );
}

export function DropOption({ value, label, hint, picture, disabled }: Option) {
  return (
    <Select.Item value={value} disabled={disabled} textValue={label} className="swipe flex min-h-[42px] cursor-pointer select-none items-center gap-3 px-3 py-1.5 outline-none data-[disabled]:cursor-not-allowed data-[disabled]:text-pencil data-[disabled]:opacity-60 data-[highlighted]:text-ink [&[data-highlighted]_.hint]:text-ink">
      {picture}
      <span className="min-w-0 flex-1">
        <span className="block font-semibold leading-snug">
          <Select.ItemText>{label}</Select.ItemText>
        </span>
        {hint && <span className="hint block text-[0.9rem] leading-snug text-pencil">{hint}</span>}
      </span>
      <Select.ItemIndicator>
        <Doodle name="check" weight={3.2} />
      </Select.ItemIndicator>
    </Select.Item>
  );
}

/** A pretty dropdown. The answer to any "pick one" on the site. */
export function Dropdown<T extends string>({
  label,
  hideLabel,
  options,
  value,
  onChange,
  placeholder = "Pick one",
  disabled,
  optional,
  error,
  hint,
  className = "",
}: {
  label: string;
  /** Keep the label for screen readers only. */
  hideLabel?: boolean;
  options: Option<T>[];
  /** Null until something is picked. */
  value: T | null;
  onChange: (value: T) => void;
  placeholder?: string;
  disabled?: boolean;
  optional?: boolean;
  error?: string | null;
  hint?: ReactNode;
  className?: string;
}) {
  const id = useId();
  const chosen = options.find((o) => o.value === value);
  const control = (
    <Select.Root value={value ?? ""} onValueChange={(v) => v && onChange(v as T)} disabled={disabled}>
      <Select.Trigger asChild id={id} aria-label={hideLabel ? label : undefined} aria-invalid={error ? true : undefined} aria-describedby={error || hint ? `${id}-say` : undefined}>
        <Sheet
          as="button"
          type="button"
          radius={8}
          fill={disabled ? "var(--color-shade)" : undefined}
          dashed={disabled}
          line={error ? "var(--color-oops)" : disabled ? "#8b86a5" : undefined}
          shadow={disabled ? 0 : 2}
          shadowColour={error ? "var(--color-oops)" : undefined}
          className={`group lift flex min-h-[46px] w-full items-center gap-2 border-0 bg-transparent px-3 py-2 sm:gap-3 sm:px-4 text-left text-[1.06rem] ${disabled ? "text-pencil" : ""} ${hideLabel ? className : ""}`}
        >
          {chosen?.picture}
          <span className={`min-w-0 flex-1 truncate ${chosen ? "font-semibold" : "text-pencil"}`}>
            <Select.Value placeholder={placeholder}>{chosen?.label}</Select.Value>
          </span>
          <Doodle name="down" weight={3.2} className="transition-transform duration-200 group-data-[state=open]:rotate-180" />
        </Sheet>
      </Select.Trigger>
      <DropPaper>
        {options.map((o) => (
          <DropOption key={o.value} {...o} />
        ))}
      </DropPaper>
    </Select.Root>
  );
  if (hideLabel) return control;
  return (
    <Field id={id} label={label} optional={optional} error={error} hint={hint} className={className}>
      {control}
    </Field>
  );
}

/** Colours to choose from, as blobs of paint. Closed until the filament is known. */
export function ColourDropdown({
  colours,
  value,
  onChange,
  label = "Colour",
  ...rest
}: {
  /** Null while no filament is picked. */
  colours: Colour[] | null;
  /** The colour's name. */
  value: string | null;
  onChange: (name: string) => void;
  label?: string;
  error?: string | null;
  hint?: ReactNode;
  className?: string;
}) {
  return (
    <Dropdown
      {...rest}
      label={label}
      value={value}
      onChange={onChange}
      disabled={!colours}
      placeholder={colours ? "Pick a colour" : "Pick a filament first"}
      options={(colours ?? []).map((c) => ({ value: c.name, label: c.name, picture: <Swatch colour={c.hex} /> }))}
    />
  );
}
