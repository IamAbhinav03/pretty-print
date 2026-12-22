import type { ComponentProps, MouseEvent, ReactNode } from "react";
import { Link } from "react-router";

import { PixelIcon, type IconName } from "./pixel/icons";
import { burstFrom } from "./sparks";

export type ButtonKind = "main" | "plain" | "ghost" | "danger" | "dark";
type Size = "s" | "m" | "l";

type Look = {
  /**
   * main: the one thing to do here (yellow marker, a burst of scribbles).
   * plain: anything else. ghost: quiet, text only.
   * danger: removes something. dark: on the sidebar.
   */
  kind?: ButtonKind;
  size?: Size;
  icon?: IconName;
  /** An icon after the label, like a chevron. */
  trail?: IconName;
  /** Swaps the label and stops clicks while something is under way. */
  busy?: string | false | null;
  /** Fill the row. */
  wide?: boolean;
  children?: ReactNode;
};

const SIZE: Record<Size, string> = {
  s: "min-h-8 px-2.5 text-[0.84rem] gap-1.5",
  m: "min-h-10 px-3.5 text-[0.94rem] gap-2",
  l: "min-h-12 px-5 text-[1.02rem] gap-2.5",
};

const KIND: Record<ButtonKind, string> = {
  main: "px px-ink px-press marker-fill bg-flame text-on-marker hover:bg-flame-2",
  plain: "px px-ink px-press bg-card text-text hover:bg-well [--px-d:3px] hover:[--px-d:4px] active:[--px-d:0px]",
  ghost: "rounded-[9px_4px_8px_5px/5px_8px_4px_9px] transition-colors text-text hover:bg-text/[0.06] active:bg-text/[0.1]",
  danger: "px px-press bg-card text-back-deep [--px-b:2px] [--px-c:var(--color-back)] [--px-dc:var(--color-back)] [--px-d:3px] hover:bg-back-wash hover:[--px-d:4px] active:[--px-d:0px]",
  dark: "rounded-[9px_4px_8px_5px/5px_8px_4px_9px] transition-colors text-on-night/85 hover:bg-on-night/[0.08] hover:text-on-night active:bg-on-night/[0.12]",
};

const OFF = "px [--px-b:2px] [--px-c:var(--ui-off-edge)] [--px-r:8px] bg-(--ui-off) text-faint cursor-not-allowed";

export function buttonClass({ kind = "plain", size = "m", wide }: Look, off = false) {
  return `wiggle-on-hover relative inline-flex select-none items-center justify-center whitespace-nowrap font-semibold leading-none no-underline ${SIZE[size]} ${off ? OFF : KIND[kind]} ${wide ? "w-full" : ""}`;
}

function Inside({ icon, trail, busy, children, size = "m" }: Look) {
  const px = size === "l" ? 24 : 18;
  return (
    <>
      {busy ? <Dots /> : icon && <PixelIcon name={icon} size={px} className="wiggle" />}
      {(busy || children) && <span className="truncate">{busy || children}</span>}
      {trail && !busy && <PixelIcon name={trail} size={px} />}
    </>
  );
}

/** Three marker dots hopping in turn: something is under way. */
function Dots() {
  return (
    <span aria-hidden className="inline-flex gap-[3px]">
      {[0, 1, 2].map((i) => (
        <span key={i} className="size-[5px] rounded-full bg-current motion-safe:animate-[pp-hop_900ms_ease-in-out_infinite]" style={{ animationDelay: `${i * 130}ms` }} />
      ))}
    </span>
  );
}

export function Button({
  kind = "plain",
  size,
  icon,
  trail,
  busy,
  wide,
  children,
  disabled,
  className = "",
  onClick,
  type = "button",
  ...rest
}: Look & Omit<ComponentProps<"button">, "children">) {
  const off = disabled || Boolean(busy);
  return (
    <button
      type={type}
      disabled={off}
      aria-busy={Boolean(busy) || undefined}
      onClick={(e: MouseEvent<HTMLButtonElement>) => {
        if (kind === "main") burstFrom(e);
        onClick?.(e);
      }}
      className={`${buttonClass({ kind, size, wide }, Boolean(disabled))} ${className}`}
      {...rest}
    >
      <Inside icon={icon} trail={trail} busy={busy} size={size}>
        {children}
      </Inside>
    </button>
  );
}

/** Looks like a button, goes somewhere. `href` for downloads and other sites. */
export function ButtonLink({ to, href, kind, size, icon, trail, wide, children, className = "", ...rest }: Look & { to?: string; href?: string; className?: string; download?: string | boolean; target?: string }) {
  const cls = `${buttonClass({ kind, size, wide })} ${className}`;
  const inside = (
    <Inside icon={icon} trail={trail} size={size}>
      {children}
    </Inside>
  );
  return to ? (
    <Link to={to} className={cls} {...rest}>
      {inside}
    </Link>
  ) : (
    <a href={href} className={cls} {...(rest as object)}>
      {inside}
    </a>
  );
}

/** A square button with only an icon. `label` is read aloud and shown on hover. */
export function IconButton({
  icon,
  label,
  kind = "ghost",
  size = "m",
  on,
  className = "",
  ...rest
}: { icon: IconName; label: string; kind?: ButtonKind; size?: Size; on?: boolean } & Omit<ComponentProps<"button">, "children">) {
  const box = size === "s" ? "size-8" : size === "l" ? "size-12" : "size-10";
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={on}
      className={`${buttonClass({ kind, size }, Boolean(rest.disabled))} ${box} !px-0 ${on ? "bg-flame-wash" : ""} ${className}`}
      {...rest}
    >
      <PixelIcon name={icon} size={size === "l" ? 24 : 18} className="wiggle" />
    </button>
  );
}
