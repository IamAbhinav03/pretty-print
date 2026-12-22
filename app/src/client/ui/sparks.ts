/*
 * A burst of marker scribbles from a point on the screen, for moments worth
 * a cheer: pressing a main button, sending a print. Little stars,
 * squiggles, dots and loops in the marker colours fly out, spin and fade.
 * Nothing happens under reduced motion.
 */

const COLOURS = ["#ffd23f", "#ff3d7f", "#2f4bff", "#00c2a0", "#ff7a1a", "#a88bff"];

/** Scribbles on a 24 px square. Stroked unless they say fill. */
const SHAPES: Array<{ d: string; fill?: boolean }> = [
  { d: "M12 3Q13.3 8.6 15 10Q20 10.8 21 12Q15.6 13.4 14.4 15Q13.4 19.6 12 21Q10.6 15.8 9.4 14.4Q4.4 13.2 3 12Q8.4 10.6 9.6 9.4Q10.8 4.4 12 3Z", fill: true },
  { d: "M2.5 14Q5.5 6.5 8.5 13Q11.5 19.5 14.5 12Q17.5 5 21.5 11.5" },
  { d: "M12 4.5Q19.5 4.7 19.5 12Q19.3 19.5 12 19.5Q4.5 19.3 4.5 12Q4.7 4.5 12 4.5Z", fill: true },
  { d: "M12 4Q11.6 12 12.2 20M4 12.3Q12 11.6 20 12" },
  { d: "M5 17Q4 9 11 7.5Q18 6.8 18.5 12Q18.5 16 14.5 16Q11 15.5 11.5 12.5Q12.5 10.5 14.5 11.5" },
  { d: "M4.5 5Q12 12.5 19 19M19 5Q12 11.5 5 19" },
];

const calm = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const SVG = "http://www.w3.org/2000/svg";

function scribble(colour: string, shape: (typeof SHAPES)[number], size: number) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(SVG, "path");
  path.setAttribute("d", shape.d);
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  if (shape.fill) {
    path.setAttribute("fill", colour);
    path.setAttribute("stroke", "var(--color-ink)");
    path.setAttribute("stroke-width", "2");
  } else {
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", colour);
    path.setAttribute("stroke-width", "3.4");
  }
  svg.appendChild(path);
  return svg;
}

export function burst(x: number, y: number, { count = 9, colours = COLOURS, spread = 46 }: { count?: number; colours?: string[]; spread?: number } = {}) {
  if (calm() || typeof document === "undefined") return;
  const turn = Math.random() * Math.PI * 2;
  for (let i = 0; i < count; i += 1) {
    const angle = turn + (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.6;
    const distance = spread * (0.65 + Math.random() * 0.6);
    const size = 12 + Math.round(Math.random() * 8);
    const shape = SHAPES[(i + Math.floor(Math.random() * SHAPES.length)) % SHAPES.length]!;
    const el = scribble(colours[i % colours.length]!, shape, size);
    Object.assign(el.style, {
      position: "fixed",
      left: `${x - size / 2}px`,
      top: `${y - size / 2}px`,
      pointerEvents: "none",
      zIndex: "100",
      overflow: "visible",
    });
    document.body.appendChild(el);
    const dx = Math.cos(angle) * distance;
    const dy = Math.sin(angle) * distance;
    const spin = (Math.random() - 0.5) * 220;
    el.animate(
      [
        { transform: "translate(0, 0) scale(0.2) rotate(0deg)", opacity: 1 },
        { transform: `translate(${dx * 0.75}px, ${dy * 0.75}px) scale(1.1) rotate(${spin * 0.6}deg)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${dx}px, ${dy + 14}px) scale(0.7) rotate(${spin}deg)`, opacity: 0 },
      ],
      { duration: 560 + Math.random() * 160, easing: "cubic-bezier(0.2, 0.7, 0.4, 1)" },
    ).finished.then(
      () => el.remove(),
      () => el.remove(),
    );
  }
}

/** Scribbles from where an element was clicked, or from its middle. */
export function burstFrom(event: { clientX: number; clientY: number; currentTarget: EventTarget | null }) {
  const el = event.currentTarget as HTMLElement | null;
  if (event.clientX || event.clientY) return burst(event.clientX, event.clientY);
  if (!el) return;
  const r = el.getBoundingClientRect();
  burst(r.left + r.width / 2, r.top + r.height / 2);
}
