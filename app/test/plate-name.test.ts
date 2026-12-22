import { describe, expect, it } from "vitest";

import { DEFAULT_PLATE_NAME, PLATE_NAME_MAX, stemOf, tidyPlateName, uniqueName, uniqueNames } from "@shared/plate-name";

describe("tidying a plate name", () => {
  it("calls a blank or missing name Untitled", () => {
    expect(tidyPlateName("")).toBe(DEFAULT_PLATE_NAME);
    expect(tidyPlateName("   ")).toBe("Untitled");
    expect(tidyPlateName(undefined)).toBe("Untitled");
    expect(tidyPlateName(null)).toBe("Untitled");
  });
  it("squeezes spaces and cuts long names", () => {
    expect(tidyPlateName("  Coat   hooks \n")).toBe("Coat hooks");
    expect(tidyPlateName("x".repeat(200))).toHaveLength(PLATE_NAME_MAX);
  });
});

describe("the stem of a numbered name", () => {
  it("drops a trailing (n)", () => {
    expect(stemOf("Untitled (3)")).toBe("Untitled");
    expect(stemOf("Untitled")).toBe("Untitled");
    expect(stemOf("Hooks (big)")).toBe("Hooks (big)");
  });
  it("keeps a name that is only a number in brackets", () => {
    expect(stemOf("(2)")).toBe("(2)");
  });
});

describe("unique plate names", () => {
  it("keeps a name nobody has", () => {
    expect(uniqueName("Untitled", [])).toBe("Untitled");
    expect(uniqueName("Hooks", ["Untitled", "Hooks (1)"])).toBe("Hooks");
  });
  it("numbers a name that is taken, from (1)", () => {
    expect(uniqueName("Untitled", ["Untitled"])).toBe("Untitled (1)");
    expect(uniqueName("Untitled", ["Untitled", "Untitled (1)"])).toBe("Untitled (2)");
  });
  it("takes the first number free", () => {
    expect(uniqueName("Untitled", ["Untitled", "Untitled (2)"])).toBe("Untitled (1)");
  });
  it("counts a numbered name from its stem", () => {
    expect(uniqueName("Untitled (1)", ["Untitled", "Untitled (1)"])).toBe("Untitled (2)");
  });
  it("ignores case", () => {
    expect(uniqueName("untitled", ["Untitled"])).toBe("untitled (1)");
  });
  it("names several at once, each unique against the ones before", () => {
    expect(uniqueNames(["", undefined, "Hooks"], ["Untitled"])).toEqual(["Untitled (1)", "Untitled (2)", "Hooks"]);
    expect(uniqueNames(["Hooks", "Hooks"], [])).toEqual(["Hooks", "Hooks (1)"]);
  });
});
