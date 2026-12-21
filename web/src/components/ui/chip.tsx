import type { ReactNode } from "react";

export type ChipTone =
  | "cream"
  | "porcelain"
  | "chrome"
  | "aqua"
  | "aquaWash"
  | "sun"
  | "sunWash"
  | "mint"
  | "mintWash"
  | "cherry"
  | "ink";

/** Bright fills carry dark ink; the one red that carries text is cherry-dk with cream. */
export const CHIP_TONE: Record<ChipTone, string> = {
  cream: "bg-cream-2 text-ink",
  porcelain: "bg-porcelain text-ink",
  chrome: "bg-chrome text-ink",
  aqua: "bg-aqua text-ink",
  aquaWash: "bg-aqua-wash text-ink",
  sun: "bg-sun text-ink",
  sunWash: "bg-sun-wash text-sun-dk",
  mint: "bg-mint text-ink",
  mintWash: "bg-mint-wash text-mint-dk",
  cherry: "bg-cherry-dk text-cream",
  ink: "bg-ink text-cream",
};

export function Chip({
  children,
  tone = "cream",
  dot,
  size = "sm",
  title,
  className = "",
}: {
  children: ReactNode;
  tone?: ChipTone;
  /** A colour dot before the label, e.g. a filament colour. */
  dot?: string;
  size?: "sm" | "md";
  title?: string;
  className?: string;
}) {
  const pad =
    size === "md"
      ? "px-[11px] py-[3px] text-[11.5px] tracking-[0.08em]"
      : "px-[9px] py-[2px] text-[11px] tracking-[0.06em]";
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-[6px] whitespace-nowrap rounded-chip border-2 border-ink font-mono font-bold uppercase leading-[1.4] ${pad} ${CHIP_TONE[tone]} ${className}`}
    >
      {dot && (
        <span
          aria-hidden
          className="h-[10px] w-[10px] flex-none rounded-full border border-ink"
          style={{ background: dot }}
        />
      )}
      {children}
    </span>
  );
}
