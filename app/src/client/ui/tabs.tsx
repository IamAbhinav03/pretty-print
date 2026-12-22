import { motion } from "motion/react";
import { Tooltip as Base } from "radix-ui";
import { useId, type ReactNode } from "react";

export type TabItem<T extends string> = { value: T; label: ReactNode; count?: number; lead?: ReactNode };

/**
 * Words on the "on" sticker sit on a marker fill, so quiet and status-coloured
 * words inside a label give way to the dark of on-marker (on a dark theme they
 * would be light, on yellow).
 */
const ON = "text-on-marker [&_.text-quiet]:text-on-marker/75 [&_.text-faint]:text-on-marker/75 [&_[class*=-deep]]:text-on-marker";

/** One row of choices where exactly one is on: a yellow marker sticker slides between them. */
export function Tabs<T extends string>({ items, value, onChange, label, size = "m", className = "" }: { items: TabItem<T>[]; value: T; onChange: (v: T) => void; label: string; size?: "s" | "m"; className?: string }) {
  const id = useId();
  return (
    <div role="tablist" aria-label={label} className={`px inline-flex max-w-full gap-0.5 overflow-x-auto bg-well p-[4px] [--px-c:var(--color-rule)] [--px-r:10px] ${className}`}>
      {items.map((item) => {
        const on = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(item.value)}
            className={`relative inline-flex flex-none items-center gap-2 whitespace-nowrap font-semibold transition-colors ${size === "s" ? "h-8 px-2.5 text-[0.84rem]" : "h-9 px-3.5 text-[0.9rem]"} ${on ? ON : "swipe text-quiet [--swipe:var(--ui-swipe-soft)] hover:text-text"}`}
          >
            {on && <motion.span layoutId={`tab-${id}`} className="px absolute inset-[2px] -rotate-1 bg-flame [--px-c:var(--color-ink)] [--px-d:2px] [--px-dc:var(--color-ink)] [--px-r:7px]" transition={{ type: "spring", stiffness: 520, damping: 34 }} />}
            <span className="relative inline-flex items-center gap-2">
              {item.lead}
              {item.label}
              {item.count != null && <span className={`tnum text-[0.78rem] ${on ? "text-on-marker/75" : "text-faint"}`}>{item.count}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** An ink-navy label that appears on hover or focus. */
export function Tip({ text, children, side = "top" }: { text: ReactNode; children: ReactNode; side?: "top" | "bottom" | "left" | "right" }) {
  return (
    <Base.Provider delayDuration={250}>
      <Base.Root>
        <Base.Trigger asChild>{children}</Base.Trigger>
        <Base.Portal>
          <Base.Content side={side} sideOffset={6} collisionPadding={10} className="z-[70] max-w-[18rem] rounded-[9px_4px_8px_5px/5px_8px_4px_9px] bg-night px-2.5 py-1.5 text-[0.8rem] font-medium leading-snug text-on-night shadow-[0_0_0_1.5px_var(--color-ink),3px_3px_0_1.5px_var(--color-flame)] motion-safe:animate-[px-rise_120ms_ease-out]">
            {text}
          </Base.Content>
        </Base.Portal>
      </Base.Root>
    </Base.Provider>
  );
}
