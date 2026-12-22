import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { DEFAULT_THEME, THEMES, themeById } from "@client/ui/theme/themes";

/*
 * The colour themes live in three places that must agree: the --color-*
 * blocks in styles.css, the list in ui/theme/themes.ts and the pre-paint
 * map in index.html. And every theme must keep its text readable.
 */

const client = path.resolve(import.meta.dirname, "../src/client");
const css = fs.readFileSync(path.join(client, "styles.css"), "utf8");
const html = fs.readFileSync(path.join(client, "index.html"), "utf8");

function vars(body: string) {
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/--color-([a-z0-9-]+):\s*([^;]+);/g)) out[m[1]!] = m[2]!.trim();
  return out;
}

const themeAt = css.indexOf("@theme static {");
const defaults = vars(css.slice(themeAt, css.indexOf("}", themeAt)));
const blocks = Object.fromEntries([...css.matchAll(/\[data-theme="([a-z-]+)"\]\s*\{([^}]*)\}/g)].map((m) => [m[1]!, vars(m[2]!)]));

const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
function luminance(hex: string) {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => lin(parseInt(h.slice(i, i + 2), 16) / 255));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}

const STATUSES = ["wait", "plan", "run", "part", "done", "back", "fail"];

describe("colour themes", () => {
  it("lists the same themes in styles.css, themes.ts and index.html", () => {
    expect(Object.keys(blocks).sort()).toEqual(THEMES.map((t) => t.id).sort());
    const map = html.slice(html.indexOf("var T = {"), html.indexOf("};", html.indexOf("var T = {")));
    for (const t of THEMES) {
      const row = map.match(new RegExp(`"?${t.id}"?: \\["(light|dark)", "(light|dark)", "(#[0-9a-f]{6})"\\]`));
      expect(row, `${t.id} in index.html`).not.toBeNull();
      expect([row![1], row![2], row![3]]).toEqual([t.tone, t.chrome, t.meta]);
    }
    expect(html).toContain(`"pp-theme"`);
  });

  it("puts the default first, and @theme holds its colours", () => {
    expect(THEMES[0]).toBe(DEFAULT_THEME);
    expect(blocks[DEFAULT_THEME.id]).toEqual(defaults);
    expect(themeById("no-such-theme")).toBe(DEFAULT_THEME);
    expect(themeById(null)).toBe(DEFAULT_THEME);
  });

  it("defines every colour in every theme, with swatches and bar colour taken from them", () => {
    for (const t of THEMES) {
      const c = blocks[t.id]!;
      expect(Object.keys(c).sort(), t.id).toEqual(Object.keys(defaults).sort());
      expect(t.meta, `${t.id} meta`).toBe(c.night);
      expect([t.swatch.bg, t.swatch.main, t.swatch.text], `${t.id} swatch`).toEqual([c.ground, c.flame, c.text]);
    }
    for (const name of ["on-marker", "on-night", "on-night-quiet", "dot", "grid"]) expect(defaults).toHaveProperty(name);
  });

  for (const t of THEMES) {
    it(`keeps ${t.name} readable`, () => {
      const c = blocks[t.id]!;
      const low: string[] = [];
      const need = (fg: string, bg: string, min = 4.5) => {
        const r = contrast(c[fg]!, c[bg]!);
        if (r < min) low.push(`${fg} on ${bg}: ${r.toFixed(2)}`);
      };
      for (const s of ["card", "ground", "well"]) for (const fg of ["text", "quiet", "faint"]) need(fg, s);
      for (const s of ["card", "ground", "link-wash"]) need("link", s);
      need("oops", "card");
      for (const s of ["flame", ...STATUSES]) {
        need(`${s}-deep`, `${s}-wash`);
        need(`${s}-deep`, "card");
      }
      for (const s of ["flame", "flame-2", ...STATUSES]) need("on-marker", s);
      for (const s of ["night", "night-2", "night-3"]) need("on-night", s);
      for (const s of ["night", "night-2"]) need("on-night-quiet", s);
      need("ink", "ground", 3);
      need("ink", "card", 3);
      expect(low).toEqual([]);
    });
  }
});
