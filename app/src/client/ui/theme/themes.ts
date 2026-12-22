/*
 * The colour themes, in the order the picker shows them, default first.
 * The colours themselves live in styles.css: @theme is the default and each
 * other theme re-points the same --color-* variables under
 * :root[data-theme="<id>"]. The swatches here are only for showing a theme
 * before you pick it (the picker rows, the cards on /kit).
 *
 * Adding one: a block in styles.css, a row here, and its tone and colour in
 * the little map in index.html. test/themes.test.ts checks all three agree
 * and that every theme keeps its contrast.
 */

export type Tone = "light" | "dark";

export type Theme = {
  id: string;
  name: string;
  /** The page: light paper with dark ink, or the other way round. */
  tone: Tone;
  /** The sidebar and phone bars, which can differ from the page (ink night). */
  chrome: Tone;
  /** The browser's bar colour: the chrome colour (--color-night). */
  meta: string;
  /** One line about it. */
  blurb: string;
  /** Paper, main action, second colour, text. */
  swatch: { bg: string; main: string; sub: string; text: string };
};

export const THEMES: readonly Theme[] = [
  {
    id: "sketchbook",
    name: "Sketchbook",
    tone: "light",
    chrome: "light",
    meta: "#f5eedf",
    blurb: "Warm dotted paper, a cream sidebar sheet, vivid markers.",
    swatch: { bg: "#fdfbf6", main: "#ffd23f", sub: "#f5eedf", text: "#1d1a33" },
  },
  {
    id: "ink-night",
    name: "Ink night",
    tone: "light",
    chrome: "dark",
    meta: "#1a1744",
    blurb: "Lavender paper beside a deep ink-navy sidebar.",
    swatch: { bg: "#fbfaff", main: "#ffd23f", sub: "#1a1744", text: "#17142e" },
  },
  {
    id: "kraft",
    name: "Kraft",
    tone: "light",
    chrome: "light",
    meta: "#bf9c6a",
    blurb: "Brown kraft paper with cream sheets pinned on.",
    swatch: { bg: "#d8c09a", main: "#ffcb3a", sub: "#bf9c6a", text: "#2b1d12" },
  },
  {
    id: "bubblegum",
    name: "Bubblegum",
    tone: "light",
    chrome: "light",
    meta: "#ffd3e4",
    blurb: "Pink paper, plum ink, a bubblegum button.",
    swatch: { bg: "#fff0f6", main: "#ff7eb9", sub: "#ffd3e4", text: "#3a0f31" },
  },
  {
    id: "riso",
    name: "Riso",
    tone: "light",
    chrome: "light",
    meta: "#ffa6d6",
    blurb: "Fluorescent pink and riso blue on newsprint.",
    swatch: { bg: "#f6f2e8", main: "#ff48b0", sub: "#0a55b3", text: "#15205e" },
  },
  {
    id: "mint",
    name: "Mint",
    tone: "light",
    chrome: "light",
    meta: "#c6ebe0",
    blurb: "Pale teal paper, sea-glass sidebar, coral button.",
    swatch: { bg: "#eaf7f3", main: "#ff8a6b", sub: "#c6ebe0", text: "#0f2e2a" },
  },
  {
    id: "blueprint",
    name: "Blueprint",
    tone: "dark",
    chrome: "dark",
    meta: "#0e2b5b",
    blurb: "Drafting blue, white ink lines, safety yellow.",
    swatch: { bg: "#153b75", main: "#ffd23f", sub: "#0e2b5b", text: "#f1f5ff" },
  },
  {
    id: "chalkboard",
    name: "Chalkboard",
    tone: "dark",
    chrome: "dark",
    meta: "#4a3727",
    blurb: "A green slate in a walnut frame, pastel chalk.",
    swatch: { bg: "#21302a", main: "#ffe680", sub: "#4a3727", text: "#efeee4" },
  },
  {
    id: "midnight",
    name: "Midnight",
    tone: "dark",
    chrome: "dark",
    meta: "#0f0924",
    blurb: "Deep violet night with neon markers.",
    swatch: { bg: "#181033", main: "#ff5ad9", sub: "#7fe3ff", text: "#ede7ff" },
  },
  {
    id: "graphite",
    name: "Graphite",
    tone: "dark",
    chrome: "dark",
    meta: "#151618",
    blurb: "Charcoal and soft pencil, one loud highlighter.",
    swatch: { bg: "#1f2023", main: "#ffd400", sub: "#151618", text: "#ededed" },
  },
];

export const DEFAULT_THEME = THEMES[0]!;

/** The theme with this id, or the default for anything unknown. */
export function themeById(id: string | null | undefined): Theme {
  return THEMES.find((t) => t.id === id) ?? DEFAULT_THEME;
}
