/** Copy numbers on the plate builder: the job's own are 1…quantity, extra copies come after. */
import { describe, expect, it } from "vitest";

import { editNumbers, extraNumbers, isExtra, orderCopies, waitingNumbers } from "@client/pages/plate-builder/copies";
import type { CopyView } from "@shared/api";

const copy = (state: CopyView["state"], objectCode: string | null = null): CopyView => ({ state, plate: objectCode ? { code: objectCode.slice(0, 7), status: "ready" } : null, objectCode });

describe("extra copy numbers", () => {
  it("start after the quantity", () => {
    expect(extraNumbers(3, [], 2)).toEqual([4, 5]);
    expect(isExtra(4, 3)).toBe(true);
    expect(isExtra(3, 3)).toBe(false);
  });
  it("never clash with numbers on the builder", () => {
    expect(extraNumbers(2, [1, 3, 5], 3)).toEqual([4, 6, 7]);
    expect(extraNumbers(2, [3], 0)).toEqual([]);
  });
});

describe("what the server is sent", () => {
  it("puts the job's own copies first and counts the extra ones", () => {
    const { ordered, extras } = orderCopies([{ n: 4 }, { n: 1 }, { n: 5 }, { n: 2 }], 3);
    expect(ordered.map((c) => c.n)).toEqual([1, 2, 4, 5]);
    expect(extras).toBe(2);
  });
  it("has no extras when every copy is the job's own", () => {
    expect(orderCopies([{ n: 2 }, { n: 1 }], 2)).toEqual({ ordered: [{ n: 2 }, { n: 1 }], extras: 0 });
  });
});

describe("waiting copies", () => {
  it("are the waiting entries of the copies list", () => {
    expect(waitingNumbers({ quantity: 3, copies: [copy("printed", "P-AAAAA-01"), copy("waiting"), copy("waiting")], counts: { printed: 1, printing: 0, planned: 0, waiting: 2, total: 3 } })).toEqual([2, 3]);
  });
  it("fall back to the counts when the list is empty", () => {
    expect(waitingNumbers({ quantity: 4, copies: [], counts: { printed: 0, printing: 0, planned: 2, waiting: 2, total: 4 } })).toEqual([3, 4]);
  });
});

describe("numbering a plate's objects to edit it", () => {
  const listed = ["P-AAAAA-01", "P-AAAAA-02", null];

  it("keeps each copy's place in the job's list", () => {
    expect(editNumbers(3, [{ code: "P-AAAAA-02", extra: false }, { code: "P-AAAAA-01", extra: false }], listed, [3])).toEqual([2, 1]);
  });
  it("numbers extra copies after the quantity", () => {
    expect(editNumbers(3, [{ code: "P-AAAAA-01", extra: false }, { code: "P-AAAAA-03", extra: true }, { code: "P-AAAAA-04", extra: true }], listed, [3])).toEqual([1, 4, 5]);
  });
  it("gives a failed plate's copies waiting numbers, not extra ones", () => {
    // A failed plate holds no copies: none of its objects are in the list, and their copies are waiting.
    expect(editNumbers(2, [{ code: "P-FFFFF-01", extra: false }, { code: "P-FFFFF-02", extra: false }], [null, null], [1, 2])).toEqual([1, 2]);
  });
  it("numbers a copy past the quantity once no waiting one is left for it", () => {
    expect(editNumbers(2, [{ code: "P-FFFFF-01", extra: false }, { code: "P-FFFFF-02", extra: false }], ["P-OTHER-01", null], [2])).toEqual([2, 3]);
  });
});
