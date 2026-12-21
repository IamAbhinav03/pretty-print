import type { ComponentProps } from "react";

/**
 * A white card on the counter. `ticket` punches the docket holes along the
 * top; `lift` makes it rise under the pointer (for clickable cards); `quiet`
 * drops to a 2px line and no shadow, for dense lists where every row
 * shouting would flatten the page.
 */
export function Card({
  ticket = false,
  lift = false,
  quiet = false,
  className = "",
  ...props
}: ComponentProps<"div"> & { ticket?: boolean; lift?: boolean; quiet?: boolean }) {
  const line = quiet ? "border-2 border-ink" : "border-[3px] border-ink shadow-stamp";
  return (
    <div
      className={`rounded-card bg-porcelain ${line} ${ticket ? "ticket" : ""} ${lift ? "lift" : ""} ${className}`}
      {...props}
    />
  );
}
