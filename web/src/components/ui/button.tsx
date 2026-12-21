import type { ComponentProps } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "quiet";
export type ButtonSize = "sm" | "md" | "lg";

const BASE =
  "inline-flex items-center justify-center gap-[8px] rounded-chip font-bold leading-none whitespace-nowrap select-none disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50";

/*
 * Enamel buttons: heavy keyline, hard shadow, they sink when pressed.
 * Primary is cherry-dk with cream (6.0:1). Its hover goes darker, not to
 * plain cherry, because cream on cherry is only 4.1:1.
 */
const VARIANT: Record<ButtonVariant, string> = {
  primary: "stamp border-[3px] border-ink bg-cherry-dk text-cream hover:bg-[#9c1d1a]",
  secondary: "stamp border-[3px] border-ink bg-aqua text-ink hover:bg-aqua-wash",
  ghost: "stamp border-[3px] border-ink bg-porcelain text-ink hover:bg-sun",
  quiet:
    "border-2 border-transparent bg-transparent text-ink-2 transition-colors hover:border-ink hover:bg-porcelain hover:text-ink",
};

const SIZE: Record<ButtonSize, string> = {
  sm: "px-[14px] py-[8px] text-[13.5px]",
  md: "px-[22px] py-[12px] text-[15px]",
  lg: "px-[30px] py-[15px] font-display text-[18px] font-normal",
};

/** The classes of a button, for a Link or anything else that should look like one. */
export function buttonClass({
  variant = "primary",
  size = "md",
  className = "",
}: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}) {
  return `${BASE} ${VARIANT[variant]} ${SIZE[size]} ${className}`.trim();
}

export type ButtonProps = ComponentProps<"button"> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

export function Button({ variant, size, className, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={buttonClass({ variant, size, className })} {...props} />;
}
