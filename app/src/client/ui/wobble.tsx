import { useEffect } from "react";

/*
 * Boiling lines: the jitter of an animated sketch. One SVG filter,
 * <filter id="pp-wobble">, roughens whatever it is put on (turbulence pushes
 * the edges about by a pixel or two); its seed steps about seven times a
 * second, so the lines shimmer like a flip book.
 *
 *   <g filter={WOBBLE_URL}>…a drawing…</g>       in an SVG
 *   style={{ filter: WOBBLE_URL }}               on an element
 *
 * Only for drawings: never on text or controls. Under reduced motion the
 * lines stay rough but still. The filter lives once in <body>; mounting
 * <WobbleFilter/> (the AppShell does) or calling useWobble() makes sure it
 * is there, however many times it is asked for.
 */

export const WOBBLE_ID = "pp-wobble";
export const WOBBLE_URL = `url(#${WOBBLE_ID})`;

const SVG = "http://www.w3.org/2000/svg";
/** Steps per second. */
const RATE = 7;

let started = false;

function ensure() {
  if (started || typeof document === "undefined") return;
  started = true;
  if (document.getElementById(WOBBLE_ID)) return;

  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("width", "0");
  svg.setAttribute("height", "0");
  Object.assign(svg.style, { position: "absolute", width: "0", height: "0", overflow: "hidden", pointerEvents: "none" });
  svg.innerHTML = `<defs><filter id="${WOBBLE_ID}" x="-4%" y="-4%" width="108%" height="108%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="1" result="noise"/><feDisplacementMap in="SourceGraphic" in2="noise" scale="2.6" xChannelSelector="R" yChannelSelector="G"/></filter></defs>`;
  document.body.appendChild(svg);

  const noise = svg.querySelector("feTurbulence")!;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  let seed = 1;
  let timer: ReturnType<typeof setInterval> | null = null;
  const run = () => {
    const go = !calm.matches && document.visibilityState === "visible";
    if (go && !timer) {
      timer = setInterval(() => {
        seed = (seed % 9) + 1;
        noise.setAttribute("seed", String(seed));
      }, 1000 / RATE);
    } else if (!go && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
  calm.addEventListener("change", run);
  document.addEventListener("visibilitychange", run);
  run();
}

/** Makes sure the boiling-line filter is on the page. */
export function useWobble() {
  useEffect(ensure, []);
}

/** The boiling-line filter, for the app shell (or any page outside it) to mount once. */
export function WobbleFilter() {
  useWobble();
  return null;
}
