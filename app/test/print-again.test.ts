/**
 * Printing a printed plate again, and the plate cards' print button: which
 * parts come along, the words for what happened, which button a card shows,
 * and the printer pictures drawn before a send. The pure parts only.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { needsPrinter, printActionOf } from "@client/pages/plates/print-action";
import { needsPrinterPicture, settleWithin } from "@client/pages/plates/printer-picture";
import { againWords, listWords } from "@client/pages/plate/words";
import type { PlateView } from "@shared/api";
import type { PlateStatus } from "@shared/status";

let again: typeof import("@server/print-again");

beforeAll(async () => {
  // The database client reads this on import; nothing here connects.
  process.env.DATABASE_URL ??= "postgresql://nobody:nobody@127.0.0.1:1/none";
  again = await import("@server/print-again");
});

const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const at = (x: number) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1];
const paint = { enforce: [1, 2], block: [] };

type Part = Parameters<typeof import("@server/print-again").againPlan>[0][number];
const part = (o: Partial<Part> = {}): Part => ({
  partId: "a",
  code: "J-7K3QX-1",
  jobCode: "J-7K3QX",
  title: "Gearbox",
  state: "done",
  rejected: false,
  paint,
  matrices: [I, at(40)],
  ...o,
});

describe("what comes along when a plate is printed again", () => {
  it("keeps every copy where it sat, each one an extra copy, with its paint", () => {
    const { kept, left } = again.againPlan([part(), part({ partId: "b", code: "J-9ZZZZ-2", jobCode: "J-9ZZZZ", state: "active", matrices: [at(90)] })]);
    expect(left).toEqual([]);
    expect(kept).toEqual([
      { partId: "a", paint, matrices: [I, at(40)], extras: 2 },
      { partId: "b", paint, matrices: [at(90)], extras: 1 },
    ]);
  });

  it("copies still waiting count towards the print first: 50 asked, 25 printed, the next 25 are its own", () => {
    const many = Array.from({ length: 25 }, (_, i) => at(i * 10));
    const { kept } = again.againPlan([part({ state: "active", matrices: many, free: 25 })]);
    expect(kept[0]!.extras).toBe(0);
    const { kept: some } = again.againPlan([part({ state: "active", matrices: many, free: 10 })]);
    expect(some[0]!.extras).toBe(15);
    const { kept: done } = again.againPlan([part({ state: "done", matrices: many, free: 25 })]);
    expect(done[0]!.extras).toBe(25);
  });

  it("leaves out parts of prints in review, rejected or cancelled, and rejected files, saying why", () => {
    const { kept, left } = again.againPlan([
      part({ partId: "a", code: "J-AAAAA-1", jobCode: "J-AAAAA", state: "review" }),
      part({ partId: "b", code: "J-BBBBB-1", jobCode: "J-BBBBB", state: "rejected" }),
      part({ partId: "c", code: "J-CCCCC-1", jobCode: "J-CCCCC", state: "sent_back" }),
      part({ partId: "d", code: "J-DDDDD-1", jobCode: "J-DDDDD", state: "withdrawn" }),
      part({ partId: "e", code: "J-EEEEE-1", jobCode: "J-EEEEE", state: "done", rejected: true }),
      part({ partId: "f", code: "J-FFFFF-1", jobCode: "J-FFFFF", state: "active" }),
    ]);
    expect(kept.map((k) => k.partId)).toEqual(["f"]);
    expect(left.map((l) => [l.partCode, l.why])).toEqual([
      ["J-AAAAA-1", "its print is in review"],
      ["J-BBBBB-1", "its print was rejected"],
      ["J-CCCCC-1", "its print was rejected"],
      ["J-DDDDD-1", "its print was cancelled"],
      ["J-EEEEE-1", "the file was rejected"],
    ]);
  });

  it("skips a part with no copies on the plate", () => {
    expect(again.againPlan([part({ matrices: [] })])).toEqual({ kept: [], left: [] });
  });

  it("says why nothing can be printed again", () => {
    expect(again.nothingLeft([])).toBe("There is nothing on this plate to print again.");
    const { left } = again.againPlan([part({ state: "withdrawn" })]);
    expect(again.nothingLeft(left)).toBe("J-7K3QX-1 cannot be printed again: its print was cancelled.");
    const two = again.againPlan([part({ state: "review" }), part({ partId: "b", code: "J-9ZZZZ-2", rejected: true })]).left;
    expect(again.nothingLeft(two)).toBe("None of it can be printed again: J-7K3QX-1 (its print is in review), J-9ZZZZ-2 (the file was rejected).");
  });
});

describe("the words for Print again", () => {
  it("lists things as people do", () => {
    expect(listWords([])).toBe("");
    expect(listWords(["a"])).toBe("a");
    expect(listWords(["a", "b"])).toBe("a and b");
    expect(listWords(["a", "b", "c"])).toBe("a, b and c");
  });
  it("says whether the copy is ready, or sliced first and why", () => {
    expect(againWords("Tray", "Tray (1)", [], false)).toBe("Tray (1) is a copy of Tray, ready to print.");
    expect(againWords("Tray", "Tray (1)", [], true)).toBe("Tray (1) is a copy of Tray. It is being sliced, then you can send it.");
    expect(againWords("Tray", "Tray (1)", [{ partCode: "J-7K3QX-1", why: "its print was cancelled" }], true)).toBe(
      "Tray (1) is a copy of Tray, without J-7K3QX-1 (its print was cancelled). It is being sliced, then you can send it.",
    );
  });
});

describe("a plate card's print button", () => {
  const plate = (status: PlateStatus, o: Partial<Pick<PlateView, "demo" | "hasFile" | "printError">> = {}) => ({ status, demo: false, hasFile: false, printError: null, ...o });

  it("sends a ready plate, slices and sends a draft, and prints a printed one again", () => {
    expect(printActionOf(plate("ready", { hasFile: true }))).toBe("send");
    expect(printActionOf(plate("draft"))).toBe("slice-send");
    expect(printActionOf(plate("printed", { hasFile: true }))).toBe("again");
  });
  it("tries a failed print again, and slices again a plate whose slicing failed", () => {
    expect(printActionOf(plate("failed", { hasFile: true, printError: "Stopped from here." }))).toBe("retry");
    expect(printActionOf(plate("failed"))).toBe("slice-send");
    // Marked failed by hand with no file: the plate page sorts that out.
    expect(printActionOf(plate("failed", { printError: "Marked as failed by an admin." }))).toBeNull();
  });
  it("has none while it slices, sends or prints, once taken apart, or for a demo plate that cannot be sent", () => {
    for (const status of ["slicing", "sending", "printing", "cancelled"] as const) expect(printActionOf(plate(status))).toBeNull();
    expect(printActionOf(plate("ready", { demo: true, hasFile: true }))).toBeNull();
    expect(printActionOf(plate("draft", { demo: true }))).toBeNull();
    expect(printActionOf(plate("printed", { demo: true }))).toBe("again");
  });
  it("needs an answering printer only to send", () => {
    expect(needsPrinter("send")).toBe(true);
    expect(needsPrinter("slice-send")).toBe(true);
    expect(needsPrinter("retry")).toBe(false);
    expect(needsPrinter("again")).toBe(false);
  });
});

describe("the printer's picture before a send", () => {
  it("is drawn only for a real plate with objects and no picture kept", () => {
    const plate = { hasPrinterPicture: false, objectCount: 3, demo: false };
    expect(needsPrinterPicture(plate)).toBe(true);
    expect(needsPrinterPicture({ ...plate, hasPrinterPicture: true })).toBe(false);
    expect(needsPrinterPicture({ ...plate, objectCount: 0 })).toBe(false);
    expect(needsPrinterPicture({ ...plate, demo: true })).toBe(false);
    expect(needsPrinterPicture(plate, true)).toBe(false);
  });
  it("is waited for only so long, and a failed drawing does not stop the send", async () => {
    expect(await settleWithin(Promise.resolve(), 50)).toBe("done");
    expect(await settleWithin(Promise.reject(new Error("no WebGL")), 50)).toBe("done");
    expect(await settleWithin(new Promise(() => {}), 20)).toBe("late");
  });
});
