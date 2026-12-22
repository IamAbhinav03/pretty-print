import type { CSSProperties, ElementType, ReactNode, Ref } from "react";

export type SheetProps = {
  /** What to render as. Default a div. */
  as?: ElementType;
  /** Size of the round corners. "full" for a pill or a circle. */
  radius?: number | "full";
  /** What it is coloured in with. Default white; "none" to see through. */
  fill?: string;
  line?: string;
  lineWidth?: number;
  dashed?: boolean;
  /** A hard shadow this many px down and to the right. */
  shadow?: number;
  /** Pale under paper, which is the default; ink under things you press. */
  shadowColour?: string;
  /**
   * Colours in the direct child marked `data-cap`, with a line under it. For
   * the picture on top of a card; add `cap-side` to it when it is on the left.
   */
  cap?: string;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
  ref?: Ref<any>;
  // Anything else goes to the element (onClick, href, aria-*…).
  [prop: string]: unknown;
};

/** A sheet of paper with an ink edge, and a hard shadow if it lies on top of something. Everything on the site is made of these. */
export function Sheet({ as: Tag = "div", radius = 14, fill, line, lineWidth, dashed, shadow, shadowColour, cap, className = "", style, ...rest }: SheetProps) {
  const look: Record<string, string | undefined> = {
    "--corner": radius === "full" ? "999px" : `${radius}px`,
    "--fill": fill === "none" ? "transparent" : fill,
    "--line": line === "none" ? "transparent" : line,
    "--line-width": lineWidth === undefined ? undefined : `${lineWidth}px`,
    "--drop": shadow ? `${shadow}px` : undefined,
    "--drop-colour": shadowColour,
    "--cap": cap,
  };
  return <Tag className={`sheet ${shadow ? "sheet-raised" : ""} ${dashed ? "sheet-dashed" : ""} ${className}`} style={{ ...look, ...style }} {...rest} />;
}
