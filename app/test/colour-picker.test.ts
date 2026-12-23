import { describe, expect, it } from "vitest";

import { addStop, fromHsv, mixHex, readTypedHex, removeStop, startGradient, toHsv } from "@client/ui/colour-logic";
import { colourLabel, gradientCss, normaliseStops } from "@shared/profile-colours";

describe("hex as you type", () => {
  it("takes #RRGGBB or RRGGBB and gives it back upper case", () => {
    expect(readTypedHex("#1a2b3c")).toEqual({ hex: "#1A2B3C", error: null });
    expect(readTypedHex("1A2B3C")).toEqual({ hex: "#1A2B3C", error: null });
    expect(readTypedHex(" ff7a00 ")).toEqual({ hex: "#FF7A00", error: null });
  });
  it("says nothing while a code is on its way", () => {
    expect(readTypedHex("")).toEqual({ hex: null, error: null });
    expect(readTypedHex("#")).toEqual({ hex: null, error: null });
    expect(readTypedHex("#1A2")).toEqual({ hex: null, error: null });
  });
  it("says why once it can no longer be a code", () => {
    expect(readTypedHex("#12G").error).toMatch(/0–9 and A–F/);
    expect(readTypedHex("#1234567").error).toMatch(/Six hex digits/);
  });
});

describe("hue, saturation and brightness", () => {
  it("goes there and back", () => {
    for (const hex of ["#FF0000", "#00FF00", "#0000FF", "#1A2B3C", "#FFFFFF", "#000000", "#FF7A00"]) expect(fromHsv(toHsv(hex))).toBe(hex);
  });
  it("reads pure colours", () => {
    expect(toHsv("#FF0000")).toEqual({ h: 0, s: 1, v: 1 });
    expect(toHsv("#00FF00").h).toBe(120);
    expect(toHsv("#808080").s).toBe(0);
  });
  it("mixes halfway", () => {
    expect(mixHex("#000000", "#FFFFFF")).toBe("#808080");
  });
});

describe("gradient stops", () => {
  it("are 2 to 4 hex codes, tidied", () => {
    expect(normaliseStops(["#ff0000", "0000ff"])).toEqual(["#FF0000", "#0000FF"]);
    expect(normaliseStops(["#FF0000"])).toBeNull();
    expect(normaliseStops(["#F00000", "#F00000", "#F00000", "#F00000", "#F00000"])).toBeNull();
    expect(normaliseStops(["#FF0000", "red"])).toBeNull();
    expect(normaliseStops("#FF0000")).toBeNull();
  });
  it("start from a solid colour as two", () => {
    const g = startGradient("#FF0000");
    expect(g).toHaveLength(2);
    expect(g[0]).toBe("#FF0000");
    expect(g[1]).not.toBe("#FF0000");
  });
  it("add one after the chosen stop, up to four", () => {
    expect(addStop(["#000000", "#FFFFFF"], 0)).toEqual({ stops: ["#000000", "#808080", "#FFFFFF"], index: 1 });
    const full = ["#000000", "#111111", "#222222", "#333333"];
    expect(addStop(full, 1).stops).toEqual(full);
  });
  it("take one away, down to two", () => {
    expect(removeStop(["#000000", "#808080", "#FFFFFF"], 1)).toEqual({ stops: ["#000000", "#FFFFFF"], index: 0 });
    expect(removeStop(["#000000", "#FFFFFF"], 1).stops).toEqual(["#000000", "#FFFFFF"]);
  });
  it("draw left to right", () => {
    expect(gradientCss(["#FF0000", "#0000FF"])).toBe("linear-gradient(90deg, #FF0000, #0000FF)");
    expect(gradientCss(["#FF0000"])).toBe("#FF0000");
  });
});

describe("colour labels", () => {
  it("use the name first", () => {
    expect(colourLabel("#FF0000", "Silk Sunset", ["#FF0000", "#FFD000"])).toBe("Silk Sunset");
  });
  it("call an unnamed gradient Gradient, with its stops", () => {
    expect(colourLabel("#FF0000", null, ["#FF0000", "#FFD000"])).toBe("Gradient #FF0000 → #FFD000");
  });
  it("fall back to the palette name, then the hex", () => {
    expect(colourLabel("black")).toBe("Black");
    expect(colourLabel("#1A2B3C", "  ")).toBe("#1A2B3C");
  });
});
