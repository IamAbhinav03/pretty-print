import { describe, expect, it } from "vitest";

import { ESTIMATE_CAP, createProgress, createTiming, estimatePercent, plainStage, readLine } from "../../slicer/src/progress.js";

/** Lines as Bambu Studio 02.09 prints them at --debug 4. */
const status = (percent: number, message: string) =>
  `[2026-12-22 16:20:01.123456] [0x0000ffff] [debug]   [BambuStudio.cpp:464 default_status_callback] percent=${percent}, warning_step=-1, message=${message}, message_type=0`;
const layer = (n: number) => status(80, `Generating G-code: layer ${n}`);
const LAYERS = "[2026-12-22 16:20:02] [0x1] [info]    [PrintObjectSlice.cpp:812 slice_volumes_inner] 1 volumes, 340 layers";

/** A clock the test moves by hand. */
function clock(start = 1_000) {
  let t = start;
  return { now: () => t, tick: (ms: number) => (t += ms) };
}

describe("reading slicer output", () => {
  it("reads a status line as a percent and plain words", () => {
    expect(readLine(status(15, "Generating walls"))).toEqual({ percent: 15, stage: "Drawing the walls" });
    expect(readLine(status(35, "Generating infill toolpath"))).toEqual({ percent: 35, stage: "Planning the infill" });
  });

  it("reads per-layer G-code lines and the layer count", () => {
    expect(readLine(layer(169))).toEqual({ layer: 169 });
    expect(readLine(LAYERS)).toEqual({ layers: 340 });
  });

  it("skips warnings (percent -1) and lines that say nothing", () => {
    expect(readLine(status(-1, "Floating regions"))).toBeNull();
    expect(readLine("[info] something else entirely")).toBeNull();
    expect(readLine("")).toBeNull();
  });

  it("knows the fixed points before and after the status callback", () => {
    expect(readLine("[info] Will start to read model file /tmp/a.3mf")).toMatchObject({ percent: 1, milestone: true });
    expect(readLine("[info] will export 3mf to /tmp/out.3mf")).toMatchObject({ percent: 97, milestone: true });
  });

  it("puts Bambu's words in plain ones, and keeps words it does not know", () => {
    expect(plainStage("Slicing mesh")).toBe("Cutting it into layers");
    expect(plainStage("Generating support")).toBe("Building supports");
    expect(plainStage("Something new")).toBe("Something new");
    expect(plainStage("  ")).toBeNull();
  });
});

describe("following a slice", () => {
  it("climbs with the status callback and never goes back", () => {
    const c = clock();
    const p = createProgress({ expectedMs: 10_000, now: c.now });
    p.feed(status(15, "Generating walls"));
    p.feed(status(71, "Generating skirt"));
    p.feed(status(70, "Optimizing toolpath"));
    const s = p.snapshot();
    expect(s.percent).toBe(71);
    expect(s.stage).toBe("Adding the brim");
    expect(s.real).toBe(true);
  });

  it("maps G-code layers onto 80 to 95 percent, in any order", () => {
    const p = createProgress();
    p.feed(LAYERS);
    p.feed(layer(170));
    expect(p.snapshot().percent).toBe(88); // 80 + 170/340 * 15 = 87.5
    p.feed(layer(20)); // another thread, behind: no step back
    expect(p.snapshot().percent).toBe(88);
    expect(p.snapshot().stage).toBe("Writing the G-code, layer 170 of 340");
    p.feed(layer(340));
    expect(p.snapshot().percent).toBe(95);
  });

  it("says 99 at most until it has finished, then 100", () => {
    const p = createProgress();
    p.feed(status(100, "Generating G-code"));
    expect(p.snapshot().percent).toBe(99);
    p.finish();
    expect(p.snapshot()).toMatchObject({ percent: 100, stage: "Done", real: true });
  });

  it("estimates from the time when the CLI says nothing, never past the cap", () => {
    const c = clock();
    const p = createProgress({ expectedMs: 10_000, now: c.now });
    c.tick(5_000);
    expect(p.snapshot()).toMatchObject({ percent: 50, real: false });
    c.tick(60_000);
    expect(p.snapshot().percent).toBe(ESTIMATE_CAP);
    p.finish();
    expect(p.snapshot().percent).toBe(100);
  });

  it("does not step back when the first real number is under the estimate", () => {
    const c = clock();
    const p = createProgress({ expectedMs: 10_000, now: c.now });
    c.tick(1_800);
    expect(p.snapshot()).toMatchObject({ percent: 18, real: false });
    p.feed(status(15, "Generating walls"));
    expect(p.snapshot()).toMatchObject({ percent: 18, stage: "Drawing the walls", real: true });
    p.feed(status(25, "Generating infill regions"));
    expect(p.snapshot().percent).toBe(25);
  });

  it("lets milestones lift an estimate without calling it real", () => {
    const c = clock();
    const p = createProgress({ expectedMs: 100_000, now: c.now });
    p.feed("[info] start Print::process");
    expect(p.snapshot()).toMatchObject({ percent: 4, stage: "Cutting it into layers", real: false });
  });

  it("estimates nothing without an expected time", () => {
    expect(estimatePercent(5_000, 0)).toBe(0);
    expect(estimatePercent(-10, 1_000)).toBe(0);
  });
});

describe("learning how long slices take", () => {
  it("expects a start-up cost plus time per triangle", () => {
    const t = createTiming({ baseMs: 1_000, perTriangleMs: 0.01 });
    expect(t.expect(100_000)).toBe(2_000);
  });

  it("moves towards what a real slice took, smoothly", () => {
    const t = createTiming({ baseMs: 1_000, perTriangleMs: 0.01 });
    t.learn(100_000, 6_000); // 0.05 ms per triangle this time
    expect(t.perTriangleMs).toBeCloseTo(0.01 * 0.6 + 0.05 * 0.4);
    t.learn(0, 6_000); // nothing to learn from
    t.learn(100_000, Number.NaN);
    expect(t.perTriangleMs).toBeCloseTo(0.026);
  });
});
