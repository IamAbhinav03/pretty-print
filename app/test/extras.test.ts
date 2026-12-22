/**
 * Extra copies (reprints) on the server: what plates ask for, what a plate
 * holds, which objects are marked extra, and when copies are refused. The
 * pure parts only; claims.db.test.ts covers the row locks.
 */
import { beforeAll, describe, expect, it } from "vitest";

import type { JobView, PartView } from "@shared/api";

let plates: typeof import("@server/plates");
let jobs: typeof import("@server/jobs");

beforeAll(async () => {
  // The database client reads this on import; nothing here connects.
  process.env.DATABASE_URL ??= "postgresql://nobody:nobody@127.0.0.1:1/none";
  plates = await import("@server/plates");
  jobs = await import("@server/jobs");
});

const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const at = (x: number) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1];
const paint = { enforce: [], block: [] };

describe("what plates ask for", () => {
  it("splits each part's copies into the job's own and extra ones", () => {
    const want = plates.wanted([{ parts: [{ partId: "a", paint, matrices: [I, I, I], extras: 1 }, { partId: "b", paint, matrices: [I] }] }]);
    expect(want.get("a")).toEqual({ copies: 2, extras: 1 });
    expect(want.get("b")).toEqual({ copies: 1, extras: 0 });
  });
  it("adds a part up across plates", () => {
    const want = plates.wanted([{ parts: [{ partId: "a", paint, matrices: [I, I], extras: 2 }] }, { parts: [{ partId: "a", paint, matrices: [I, I] }] }]);
    expect(want.get("a")).toEqual({ copies: 2, extras: 2 });
  });
  it("never counts more extras than there are copies", () => {
    expect(plates.extrasOf({ matrices: [I], extras: 5 })).toBe(1);
    expect(plates.extrasOf({ matrices: [I, I], extras: -1 })).toBe(0);
    expect(plates.extrasOf({ matrices: [I, I] })).toBe(0);
  });
});

describe("objects on a plate", () => {
  it("numbers them in order and marks the last extras of each part", () => {
    const objects = plates.objectsOf([
      { partId: "a", paint, matrices: [at(1), at(2), at(3)], extras: 2 },
      { partId: "b", paint, matrices: [at(4)], extras: 1 },
      { partId: "c", paint, matrices: [at(5)] },
    ]);
    expect(objects.map((o) => [o.partId, o.n, o.extra])).toEqual([
      ["a", 1, false],
      ["a", 2, true],
      ["a", 3, true],
      ["b", 4, true],
      ["c", 5, false],
    ]);
    expect(objects[2]!.matrix).toEqual(at(3));
  });
  it("claims back only the job's own copies", () => {
    const held = plates.heldBy({
      objects: [
        { partId: "a", extra: false },
        { partId: "a", extra: true },
        { partId: "a", extra: false },
        { partId: "b", extra: true },
      ],
    });
    expect([...held]).toEqual([["a", 2]]);
  });
});

describe("refusing copies", () => {
  const part = (state: "active" | "done" | "review" | "rejected" | "withdrawn" | "sent_back", free = 0, rejected = false) => ({ code: "J-7K3QX-1", jobCode: "J-7K3QX", state, rejected, free });

  it("lets waiting copies of a job in the queue on, as before", () => {
    expect(plates.refusal(part("active", 2), 2)).toBeNull();
    expect(plates.refusal(part("active", 2), { copies: 2, extras: 0 })).toBeNull();
  });
  it("keeps today's words when too few are waiting", () => {
    expect(plates.refusal(part("active", 0), 1)).toBe("Every copy of J-7K3QX-1 is already on a plate.");
    expect(plates.refusal(part("active", 1), 3)).toBe("Only 1 copy of J-7K3QX-1 is waiting, not 3.");
    expect(plates.refusal(part("active", 2), 3)).toBe("Only 2 copies of J-7K3QX-1 are waiting, not 3.");
  });
  it("needs nothing waiting for extra copies of a job in the queue or done", () => {
    expect(plates.refusal(part("active", 0), { copies: 0, extras: 3 })).toBeNull();
    expect(plates.refusal(part("done", 0), { copies: 0, extras: 1 })).toBeNull();
    expect(plates.refusal(part("active", 1), { copies: 1, extras: 2 })).toBeNull();
  });
  it("still checks the waiting ones when extras come with them", () => {
    expect(plates.refusal(part("active", 0), { copies: 1, extras: 2 })).toBe("Every copy of J-7K3QX-1 is already on a plate.");
  });
  it("takes only extra copies of a job that is done", () => {
    expect(plates.refusal(part("done", 2), 1)).toBe("J-7K3QX is done, so only extra copies of it can go on a plate.");
  });
  it("refuses review, rejected and cancelled jobs, extras or not", () => {
    for (const state of ["review", "rejected", "withdrawn", "sent_back"] as const) {
      expect(plates.refusal(part(state, 2), 1)).toMatch(/^J-7K3QX is .+, so it cannot go on a plate\.$/);
      expect(plates.refusal(part(state, 2), { copies: 0, extras: 1 })).toMatch(/^J-7K3QX is .+, so it cannot go on a plate\.$/);
    }
    expect(plates.refusal(part("review"), { copies: 0, extras: 1 })).toBe("J-7K3QX is still in review (approve it first), so it cannot go on a plate.");
  });
  it("refuses a rejected file, extras or not", () => {
    expect(plates.refusal(part("active", 2, true), 1)).toBe("J-7K3QX-1 was rejected, so it cannot go on a plate.");
    expect(plates.refusal(part("done", 0, true), { copies: 0, extras: 1 })).toBe("J-7K3QX-1 was rejected, so it cannot go on a plate.");
  });
});

describe("the job search's order", () => {
  const counts = (waiting: number) => ({ printed: 0, printing: 0, planned: 0, waiting, total: Math.max(1, waiting) });
  const partOf = (o: Partial<PartView>) => ({ rejected: null, material: "PLA", colourName: "Black", counts: counts(0), ...o }) as PartView;
  const job = (state: JobView["state"], parts: PartView[]) => ({ state, parts });

  it("puts approved jobs with copies waiting first", () => {
    expect(jobs.hasWaiting(job("active", [partOf({ counts: counts(1) })]))).toBe(true);
    expect(jobs.hasWaiting(job("active", [partOf({})]))).toBe(false);
    expect(jobs.hasWaiting(job("done", [partOf({ counts: counts(1) })]))).toBe(false);
    expect(jobs.hasWaiting(job("active", [partOf({ counts: counts(1), rejected: { reason: "", at: "" } })]))).toBe(false);
  });
  it("looks only at the filament asked for", () => {
    const j = job("active", [partOf({ counts: counts(2), material: "PETG", colourName: "White" }), partOf({})]);
    expect(jobs.hasWaiting(j, { material: "PLA", colour: "black" })).toBe(false);
    expect(jobs.hasWaiting(j, { material: "PETG", colour: "white" })).toBe(true);
  });
});
