/** Colour families for the history's colour filter. */
import { describe, expect, it } from "vitest";

import { familyOf } from "@shared/colour-family";

describe("colour families", () => {
  it("names the makerspace's spools as people would", () => {
    expect(familyOf("#f72323")).toBe("red");
    expect(familyOf("#161616")).toBe("black");
    expect(familyOf("#000000")).toBe("black");
    expect(familyOf("#FFFFFFFF")).toBe("white");
    expect(familyOf("#46a8f9")).toBe("blue");
    expect(familyOf("#0078bf")).toBe("blue");
    expect(familyOf("#00c1ae")).toBe("teal");
    expect(familyOf("#f8f81c")).toBe("yellow");
    expect(familyOf("#8e24aa")).toBe("purple");
    expect(familyOf("#37b24d")).toBe("green");
    expect(familyOf("#f2754e")).toBe("orange");
    expect(familyOf("#8a5a35")).toBe("brown");
    expect(familyOf("#ff9ec4")).toBe("pink");
    expect(familyOf("#8e8e93")).toBe("grey");
    expect(familyOf("#f55a7c")).toBe("pink");
    expect(familyOf("#6c5bb1")).toBe("purple");
    expect(familyOf("#f4e2c1")).toBe("white");
    expect(familyOf("#e72f1d")).toBe("red");
    expect(familyOf("#8bd5ee")).toBe("blue");
    expect(familyOf("#c8d5cf")).toBe("grey");
  });

  it("is null for what is not a colour", () => {
    expect(familyOf(null)).toBeNull();
    expect(familyOf("red")).toBeNull();
  });
});
