import type { ComponentProps, ReactNode } from "react";
import { Link } from "react-router";

import { Doodle, type DoodleName } from "./doodles";
import { Sketch } from "./sketch";

type Look = {
  /** main: the one thing to do here. plain: anything else. */
  kind?: "main" | "plain";
  size?: "m" | "l";
  icon?: DoodleName;
  /** Swaps the label and stops clicks while something is under way. */
  busy?: string | false | null;
  children: ReactNode;
};

const inside = ({ icon, busy, children, size }: Look) => (
  <>
    {icon && !busy && <Doodle name={icon} size={size === "l" ? 26 : 21} />}
    <span>{busy || children}</span>
  </>
);

const look = ({ kind = "plain", size = "m" }: Look, off?: boolean) => ({
  shape: "box" as const,
  radius: 20,
  fill: off ? undefined : kind === "main" ? "var(--color-tomato)" : undefined,
  paper: off ? "#efedf2" : "#fff",
  dashed: off,
  lineWidth: size === "l" ? 3.6 : 3,
  className: `press inline-flex items-center justify-center gap-2 font-bold leading-tight text-center no-underline text-ink ${
    size === "l" ? "min-h-[60px] px-7 py-3 text-[1.35rem]" : "min-h-[46px] px-5 py-2 text-[1.05rem]"
  } ${off ? "text-pencil" : ""}`,
});

export function Button({ kind, size, icon, busy, children, disabled, className = "", ...rest }: Look & Omit<ComponentProps<"button">, "children">) {
  const props = { kind, size, icon, busy, children };
  const shared = look(props, disabled || Boolean(busy));
  return (
    <Sketch as="button" type="button" disabled={disabled || Boolean(busy)} {...shared} {...rest} className={`${shared.className} ${className}`}>
      {inside(props)}
    </Sketch>
  );
}

/** Looks like a button, goes somewhere. Use `href` for downloads. */
export function ButtonLink({ to, href, kind, size, icon, children, className = "", ...rest }: Look & { to?: string; href?: string; className?: string; [prop: string]: unknown }) {
  const props = { kind, size, icon, children };
  const shared = look(props);
  return (
    <Sketch as={to ? Link : "a"} {...(to ? { to } : { href })} {...shared} {...rest} className={`${shared.className} ${className}`}>
      {inside(props)}
    </Sketch>
  );
}

/** A small round button with only a drawing. `label` is read aloud and shown on hover. */
export function IconButton({ icon, label, on, className = "", ...rest }: { icon: DoodleName; label: string; on?: boolean } & Omit<ComponentProps<"button">, "children">) {
  return (
    <Sketch
      as="button"
      type="button"
      shape="circle"
      fill={on ? "var(--color-highlighter)" : undefined}
      aria-label={label}
      aria-pressed={on}
      title={label}
      {...rest}
      className={`press inline-grid size-[44px] flex-none place-items-center ${className}`}
    >
      <Doodle name={icon} />
    </Sketch>
  );
}
