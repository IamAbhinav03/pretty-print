import { describe, expect, it } from "vitest";

import { nextAccent } from "@shared/printer-look";
import { tidyPrinterName, uniquePrinterName } from "@shared/printer-name";

describe("uniquePrinterName", () => {
  it("keeps a free name", () => expect(uniquePrinterName("Voron 2.4", ["Prusa"])).toBe("Voron 2.4"));
  it("numbers from 2", () => expect(uniquePrinterName("Voron 2.4", ["voron 2.4"])).toBe("Voron 2.4 (2)"));
  it("skips taken numbers", () => expect(uniquePrinterName("Voron 2.4", ["Voron 2.4", "Voron 2.4 (2)"])).toBe("Voron 2.4 (3)"));
  it("counts from the stem", () => expect(uniquePrinterName("Voron 2.4 (2)", ["Voron 2.4 (2)"])).toBe("Voron 2.4 (3)"));
});

describe("tidyPrinterName", () => {
  it("squeezes spaces", () => expect(tidyPrinterName("  A   B ")).toBe("A B"));
});

describe("nextAccent", () => {
  it("starts with orange", () => expect(nextAccent([])).toBe("orange"));
  it("takes the least used", () => expect(nextAccent(["orange", "yellow"])).toBe("pink"));
  it("cycles round", () => expect(nextAccent(["orange", "yellow", "pink", "mint", "sky", "violet", "blue"])).toBe("orange"));
});
