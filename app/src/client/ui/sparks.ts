/*
 * A little burst of pixel sparks from a point on the screen, for moments
 * worth a cheer: pressing a main button, sending a print. Nothing happens
 * under reduced motion.
 */

const COLOURS = ["#f2552c", "#ffb020", "#7c5cff", "#23a26d", "#3b5bdb"];

const calm = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function burst(x: number, y: number, { count = 8, colours = COLOURS, spread = 34 }: { count?: number; colours?: string[]; spread?: number } = {}) {
  if (calm() || typeof document === "undefined") return;
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
    const distance = spread * (0.6 + Math.random() * 0.6);
    const size = Math.random() < 0.3 ? 6 : 4;
    const spark = document.createElement("span");
    Object.assign(spark.style, {
      position: "fixed",
      left: `${x - size / 2}px`,
      top: `${y - size / 2}px`,
      width: `${size}px`,
      height: `${size}px`,
      background: colours[i % colours.length]!,
      pointerEvents: "none",
      zIndex: "100",
    });
    document.body.appendChild(spark);
    const dx = Math.cos(angle) * distance;
    const dy = Math.sin(angle) * distance;
    spark
      .animate(
        [
          { transform: "translate(0, 0) scale(1)", opacity: 1 },
          { transform: `translate(${dx * 0.7}px, ${dy * 0.7}px) scale(1)`, opacity: 1, offset: 0.6 },
          { transform: `translate(${dx}px, ${dy + 8}px) scale(0.5)`, opacity: 0 },
        ],
        { duration: 420, easing: "steps(7, end)" },
      )
      .finished.then(() => spark.remove(), () => spark.remove());
  }
}

/** Sparks from the middle of an element, or from where it was clicked. */
export function burstFrom(event: { clientX: number; clientY: number; currentTarget: EventTarget | null }) {
  const el = event.currentTarget as HTMLElement | null;
  if (event.clientX || event.clientY) return burst(event.clientX, event.clientY);
  if (!el) return;
  const r = el.getBoundingClientRect();
  burst(r.left + r.width / 2, r.top + r.height / 2);
}
