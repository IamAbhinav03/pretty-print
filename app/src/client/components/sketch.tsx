import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ElementType, type ReactNode, type Ref } from "react";

import { markerLoop, random, seedOf, shapePoints, smooth, streaks, wobble, type Shape } from "@client/lib/sketch";

export type SketchProps = {
  /** What to render as. Default a div. */
  as?: ElementType;
  shape?: Shape;
  /** Corner size for a box. */
  radius?: number;
  /** Marker colour inside. Sits slightly off the outline, like a quick print. */
  fill?: string;
  /** What is under the colour. Default white paper; "none" to see through. */
  paper?: string;
  line?: string;
  lineWidth?: number;
  dashed?: boolean;
  /** How far the colour slips from the outline, px. */
  slip?: number;
  /** Marker streaks in the fill. On by default when there is a fill. */
  streaky?: boolean;
  /** Same seed, same drawing. Give lists a steady one. */
  seed?: string | number;
  /** Redraw the line like a flipbook: on hover (default), always, or never. */
  boil?: "hover" | "always" | "never";
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
  ref?: Ref<any>;
  // Anything else goes to the element (onClick, href, aria-*…).
  [prop: string]: unknown;
};

const FRAMES = 3;

/** A box whose edges are drawn by hand. Everything on the site is made of these. */
export function Sketch({
  as: Tag = "div",
  shape = "box",
  radius = 18,
  fill,
  paper = "var(--color-paper)",
  line = "var(--color-ink)",
  lineWidth = 3,
  dashed = false,
  slip = fill ? 2.5 : 0,
  streaky = Boolean(fill),
  seed,
  boil = "hover",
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
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      setSize((s) => (s && s.w === w && s.h === h ? s : { w, h }));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const number = typeof seed === "number" ? seed : seedOf(seed ?? id);

  const drawing = useMemo(() => {
    if (!size || size.w < 2 || size.h < 2) return null;
    const { w, h } = size;
    const base = shapePoints(shape, w, h, radius, random(number));
    const amount = shape === "sticker" ? 0.5 : Math.min(1.7, 0.7 + Math.min(w, h) / 220);
    const frames = Array.from({ length: boil === "never" ? 1 : FRAMES }, (_, i) => {
      const rand = random(number + 101 * (i + 1));
      return { heavy: markerLoop(base, amount, rand), light: markerLoop(base, amount * 1.25, rand) };
    });
    const rand = random(number + 7);
    return { area: smooth(wobble(base, amount * 0.6, rand), true), frames, streaks: streaks(w, h, rand) };
  }, [size, shape, radius, number, boil]);

  return (
    <Tag ref={setRef} className={`sketch ${boil === "always" ? "sketch-boiling" : boil === "hover" ? "sketch-hover" : ""} ${className}`} style={style} {...rest}>
      {drawing && (
        <svg aria-hidden className="sketch-lines" width={size!.w} height={size!.h}>
          {paper !== "none" && <path d={drawing.area} fill={paper} />}
          {fill && (
            <g transform={`translate(${slip} ${slip})`}>
              <path d={drawing.area} fill={fill} />
              {streaky && (
                <>
                  <clipPath id={`${id}c`}>
                    <path d={drawing.area} />
                  </clipPath>
                  <path d={drawing.streaks} clipPath={`url(#${id}c)`} stroke="#000" strokeOpacity={0.07} strokeWidth={9} strokeLinecap="round" fill="none" />
                </>
              )}
            </g>
          )}
          {drawing.frames.map((frame, i) => (
            <g key={i} className={`frame frame-${i}`} fill="none" stroke={line} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dashed ? "9 9" : undefined}>
              <path d={frame.heavy} strokeWidth={lineWidth} />
              {!dashed && <path d={frame.light} strokeWidth={lineWidth * 0.55} />}
            </g>
          ))}
        </svg>
      )}
      {children}
    </Tag>
  );
}
