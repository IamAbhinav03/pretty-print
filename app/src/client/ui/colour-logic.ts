import { MAX_STOPS, MIN_STOPS, normaliseHex } from "@shared/profile-colours";

/*
 * The sums behind the colour picker, kept apart from React so they can be
 * tested: hex to hue/saturation/brightness and back, what the hex box says
 * as you type, and adding or taking away a gradient's stops.
 */

/** Hue 0–360, saturation and brightness 0–1. */
export type Hsv = { h: number; s: number; v: number };

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export function toHsv(hex: string): Hsv {
  const tidy = normaliseHex(hex) ?? "#808080";
  const n = Number.parseInt(tidy.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

export function fromHsv({ h, s, v }: Hsv): string {
  const hh = (((h % 360) + 360) % 360) / 60;
  const ss = clamp(s, 0, 1);
  const vv = clamp(v, 0, 1);
  const c = vv * ss;
  const x = c * (1 - Math.abs((hh % 2) - 1));
  const [r, g, b] = hh < 1 ? [c, x, 0] : hh < 2 ? [x, c, 0] : hh < 3 ? [0, c, x] : hh < 4 ? [0, x, c] : hh < 5 ? [x, 0, c] : [c, 0, x];
  const m = vv - c;
  const byte = (n: number) => Math.round((n + m) * 255).toString(16).padStart(2, "0");
  return `#${byte(r)}${byte(g)}${byte(b)}`.toUpperCase();
}

/**
 * What the hex box says while you type: the colour once it is a whole code
 * ("#1a2b3c" or "1A2B3C", given back as "#1A2B3C"), a reason once it can no
 * longer become one, and neither while it is still on its way.
 */
export function readTypedHex(text: string): { hex: string | null; error: string | null } {
  const bare = text.trim().replace(/^#/, "");
  if (bare === "") return { hex: null, error: null };
  if (/[^0-9a-f]/i.test(bare)) return { hex: null, error: "Only 0–9 and A–F, like #1A2B3C." };
  if (bare.length > 6) return { hex: null, error: "Six hex digits, like #1A2B3C." };
  return { hex: normaliseHex(bare), error: null };
}

/** Halfway between two colours. */
export function mixHex(a: string, b: string): string {
  const x = Number.parseInt((normaliseHex(a) ?? "#808080").slice(1), 16);
  const y = Number.parseInt((normaliseHex(b) ?? "#808080").slice(1), 16);
  const part = (shift: number) => Math.round((((x >> shift) & 255) + ((y >> shift) & 255)) / 2);
  return `#${[16, 8, 0].map((s) => part(s).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

/** The same colour turned round the wheel: a second stop that is plainly different from the first. */
export const turnHue = (hex: string, degrees: number) => {
  const c = toHsv(hex);
  return fromHsv({ h: c.h + degrees, s: Math.max(c.s, 0.5), v: Math.max(c.v, 0.6) });
};

/** A solid colour as a gradient's first two stops. */
export const startGradient = (hex: string): string[] => [hex, turnHue(hex, 120)];

/**
 * One more stop, after the `at`-th, halfway to the next one (or, after the
 * last, halfway back to the one before). Where it went, for selecting. Full
 * at four: nothing changes.
 */
export function addStop(stops: readonly string[], at: number): { stops: string[]; index: number } {
  if (stops.length >= MAX_STOPS || stops.length === 0) return { stops: [...stops], index: clamp(at, 0, Math.max(0, stops.length - 1)) };
  const i = clamp(at, 0, stops.length - 1);
  const next = stops[i + 1] ?? stops[i - 1] ?? stops[i]!;
  const made = mixHex(stops[i]!, next);
  const out = [...stops];
  out.splice(i + 1, 0, made);
  return { stops: out, index: i + 1 };
}

/** Without the `at`-th stop, and which to select after. Never fewer than two. */
export function removeStop(stops: readonly string[], at: number): { stops: string[]; index: number } {
  if (stops.length <= MIN_STOPS) return { stops: [...stops], index: clamp(at, 0, stops.length - 1) };
  const out = stops.filter((_, i) => i !== at);
  return { stops: out, index: clamp(at - 1, 0, out.length - 1) };
}
