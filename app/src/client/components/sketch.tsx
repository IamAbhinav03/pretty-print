import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ElementType, type ReactNode, type Ref } from "react";

import { random, seedOf, shapePoints, smooth, strokeLine, wobble, type Shape } from "@client/lib/sketch";

export type SketchProps = {
  /** What to render as. Default a div. */
  as?: ElementType;
  shape?: Shape;
  /** Size of the tight corners of a box. */
  radius?: number;
  /** What it is coloured in with. Default white; "none" to see through. */
  fill?: string;
  line?: string;
  lineWidth?: number;
  dashed?: boolean;
  /** A hard shadow this many px down and to the right. */
  shadow?: number;
  shadowColour?: string;
  /**
   * Colours in the part under the direct child marked `data-cap`, right up to
   * the outline, with a line where it ends. For the picture on top of a card.
   */
  cap?: string;
  /** Same seed, same drawing. Give lists a steady one. */
  seed?: string | number;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
  ref?: Ref<any>;
  // Anything else goes to the element (onClick, href, aria-*…).
  [prop: string]: unknown;
};

type Size = { w: number; h: number; cap: { x: number; y: number; w: number; h: number } | null };
const equal = (a: Size | null, b: Size) => a !== null && JSON.stringify(a) === JSON.stringify(b);

/** A box whose edge is drawn by hand, with a hard shadow if it has one. Everything on the site is made of these. */
export function Sketch({
  as: Tag = "div",
  shape = "box",
  radius = 14,
  fill = "var(--color-paper)",
  line = "var(--color-ink)",
  lineWidth = 2.5,
  dashed = false,
  shadow = 0,
  shadowColour = "var(--color-ink)",
  cap,
  seed,
  className = "",
  style,
  children,
  ref: outer,
  ...rest
}: SketchProps) {
  const id = useId();
  const ref = useRef<HTMLElement>(null);
  // Dropdowns and dialogs hand their own ref through; keep both.
  const setRef = useCallback(
    (el: HTMLElement | null) => {
      ref.current = el;
      if (typeof outer === "function") (outer as (el: HTMLElement | null) => void)(el);
      else if (outer) (outer as { current: HTMLElement | null }).current = el;
    },
    [outer],
  );
  const [size, setSize] = useState<Size | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const top = el.querySelector<HTMLElement>(":scope > [data-cap]");
      const next: Size = { w: el.offsetWidth, h: el.offsetHeight, cap: top && { x: top.offsetLeft, y: top.offsetTop, w: top.offsetWidth, h: top.offsetHeight } };
      setSize((s) => (equal(s, next) ? s : next));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    const top = el.querySelector(":scope > [data-cap]");
    if (top) watch.observe(top);
    return () => watch.disconnect();
  }, []);

  const number = typeof seed === "number" ? seed * 7919 + 13 : seedOf(seed ?? id);

  const drawing = useMemo(() => {
    if (!size || size.w < 2 || size.h < 2) return null;
    const { w, h, cap: top } = size;
    const rand = random(number);
    const points = wobble(shapePoints(shape, w, h, radius, rand), Math.min(0.9, 0.3 + Math.min(w, h) / 400), rand);
    // The coloured part runs under the outline; a line closes the sides that do not reach it.
    const near = 8;
    let colour: { x: number; y: number; w: number; h: number } | null = null;
    const edges: Array<{ d: string; at: string }> = [];
    if (top) {
      const right = top.x + top.w >= w - near;
      const bottom = top.y + top.h >= h - near;
      colour = { x: -16, y: -16, w: (right ? w + 16 : top.x + top.w) + 16, h: (bottom ? h + 16 : top.y + top.h) + 16 };
      if (!bottom) edges.push({ d: strokeLine(w, 0.8, rand), at: `translate(0 ${top.y + top.h})` });
      if (!right) edges.push({ d: strokeLine(h, 0.8, rand), at: `translate(${top.x + top.w} 0) rotate(90)` });
    }
    return { d: smooth(points, true), colour, edges };
  }, [size, shape, radius, number]);

  return (
    <Tag ref={setRef} className={`sketch ${className}`} style={style} {...rest}>
      {drawing && (
        <svg aria-hidden className="sketch-lines" width={size!.w} height={size!.h}>
          {shadow > 0 && <path className="sketch-shadow" d={drawing.d} fill={shadowColour} stroke={shadowColour} strokeWidth={lineWidth} style={{ "--drop": `${shadow}px` } as CSSProperties} />}
          {fill !== "none" && <path d={drawing.d} fill={fill} />}
          {cap && drawing.colour && (
            <>
              <clipPath id={`${id}c`}>
                <path d={drawing.d} />
              </clipPath>
              <g clipPath={`url(#${id}c)`}>
                <rect x={drawing.colour.x} y={drawing.colour.y} width={drawing.colour.w} height={drawing.colour.h} fill={cap} style={{ transition: "fill 240ms" }} />
                {drawing.edges.map((e, i) => (
                  <path key={i} d={e.d} transform={e.at} fill="none" stroke={line} strokeWidth={lineWidth} />
                ))}
              </g>
            </>
          )}
          <g fill="none" stroke={line} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dashed ? "9 8" : undefined}>
            <path d={drawing.d} strokeWidth={lineWidth} />
            {/* A marker presses harder one way than the other. */}
            {!dashed && lineWidth > 1.5 && <path d={drawing.d} strokeWidth={lineWidth * 0.6} transform="translate(0.7 0.5)" />}
          </g>
        </svg>
      )}
      {children}
    </Tag>
  );
}
