import { describe, expect, it } from "vitest";

import { isAccent, nextAccent, tidyAccent } from "@shared/printer-look";

describe("printer accents", () => {
  it("keeps marker names", () => {
    expect(tidyAccent("mint")).toBe("mint");
    expect(tidyAccent(" Pink ")).toBe("pink");
  });

  it("tidies hex colours to lowercase #rrggbb", () => {
    expect(tidyAccent("#FF7A00")).toBe("#ff7a00");
    expect(tidyAccent("ff7a00")).toBe("#ff7a00");
    expect(tidyAccent("#abc")).toBe("#aabbcc");
  });

  it("refuses anything else", () => {
    for (const v of ["", "#ff7a0", "#gggggg", "red", "#ff7a0011", "url(x)"]) expect(tidyAccent(v)).toBeNull();
  });

  it("knows both kinds", () => {
    expect(isAccent("sky")).toBe(true);
    expect(isAccent("#123abc")).toBe(true);
    expect(isAccent("#123")).toBe(false);
    expect(isAccent("teal")).toBe(false);
  });

  it("a hex colour in use does not stop the markers cycling", () => {
    expect(nextAccent(["#123abc", "orange"])).toBe("yellow");
  });
});
