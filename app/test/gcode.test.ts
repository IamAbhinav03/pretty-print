import { describe, expect, it } from "vitest";

import { FEATURES, OTHER_FEATURE, featureId } from "@client/three/gcode/features";
import { createParser, parseGcode, type Toolpaths } from "@client/three/gcode/parse";

/** A tiny Bambu Studio file: header, start G-code, two layers, end G-code. */
const BAMBU = `; HEADER_BLOCK_START
; BambuStudio 02.09.02.65
; model printing time: 26m 23s; total estimated time: 1h 2m 5s
; total layer number: 2
; total filament weight [g] : 5.07
; HEADER_BLOCK_END
; CONFIG_BLOCK_START
; filament_colour = #00AE42;#FFFFFF
; CONFIG_BLOCK_END
; EXECUTABLE_BLOCK_START
; FEATURE: Custom
G90
G1 X10 Y10 Z5 F3000
M83
G1 X60 Y10 E12 ; purge line, not drawn
; MACHINE_START_GCODE_END
M83 ; use relative distances for extrusion
; CHANGE_LAYER
; Z_HEIGHT: 0.2
; LAYER_HEIGHT: 0.2
G1 E-.8 F1800
G1 X100 Y100 F30000
G1 Z.2
G1 E.8 F1800
; FEATURE: Outer wall
; LINE_WIDTH: 0.42
G1 X110 Y100 E.5
G1 X110 Y110 E.5
; FEATURE: Sparse infill
; LINE_WIDTH: 0.45
G1 X100 Y110 E.5
; WIPE_START
G1 X100 Y105 E-.3
; WIPE_END
; CHANGE_LAYER
; Z_HEIGHT: 0.4
; LAYER_HEIGHT: 0.2
G1 Z.4
; FEATURE: Inner wall
G1 X100 Y100 E.5
; FEATURE: Custom
; MACHINE_END_GCODE_START
G1 Z10 F900
G1 X0 Y250 E2
; EXECUTABLE_BLOCK_END
`;

const point = (a: Float32Array, i: number) => Array.from(a.subarray(i * 3, i * 3 + 3));
const close = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, 4));
const name = (t: Toolpaths, i: number) => FEATURES[t.extrusions.feature[i]!]!.name;

describe("G-code parsing: layers and features", () => {
  const t = parseGcode(BAMBU);

  it("finds the layers with their heights", () => {
    expect(Array.from(t.layerZ)).toEqual([expect.closeTo(0.2, 5), expect.closeTo(0.4, 5)]);
    expect(Array.from(t.layerHeight)).toEqual([expect.closeTo(0.2, 5), expect.closeTo(0.2, 5)]);
  });

  it("draws only what is between the start and end G-code", () => {
    expect(t.extrusions.count).toBe(4);
    expect(Array.from(t.extrusions.layer)).toEqual([0, 0, 0, 1]);
    // Nothing reaches the purge line (y = 10) or the park spot (y = 250).
    expect(t.bounds!.min[1]).toBeCloseTo(100);
    expect(t.bounds!.max[1]).toBeCloseTo(110);
  });

  it("tags each extrusion with its feature and width", () => {
    expect([0, 1, 2, 3].map((i) => name(t, i))).toEqual(["Outer wall", "Outer wall", "Sparse infill", "Inner wall"]);
    expect(t.extrusions.shape[0]).toBeCloseTo(0.42);
    expect(t.extrusions.shape[2 * 2]).toBeCloseTo(0.45);
    expect(t.extrusions.shape[1]).toBeCloseTo(0.2);
    expect(t.featureCounts[featureId("Outer wall")]).toBe(2);
  });

  it("puts segments where the moves go", () => {
    close(point(t.extrusions.start, 0), [100, 100, 0.2]);
    close(point(t.extrusions.end, 0), [110, 100, 0.2]);
    close(point(t.extrusions.end, 3), [100, 100, 0.4]);
  });

  it("keeps travels and wipes apart from extrusions, numbering every move in its layer", () => {
    // Layer 0: travel in, drop to 0.2, three extrusions, a wipe. Layer 1: up to 0.4, one extrusion.
    expect(Array.from(t.layerMoves)).toEqual([6, 2]);
    expect(Array.from(t.extrusions.order)).toEqual([2, 3, 4, 1]);
    expect(t.travels.count).toBe(4);
    expect(Array.from(t.travels.layer)).toEqual([0, 0, 0, 1]);
    expect(Array.from(t.travels.order)).toEqual([0, 1, 5, 0]);
  });

  it("reads the header: time, weight and filament colours", () => {
    expect(t.info.seconds).toBe(3600 + 2 * 60 + 5);
    expect(t.info.grams).toBeCloseTo(5.07);
    expect(t.info.filamentColours).toEqual(["#00AE42", "#FFFFFF"]);
  });

  it("gives the same answer however the text is cut up", () => {
    const parser = createParser();
    for (let i = 0; i < BAMBU.length; i += 7) parser.feed(BAMBU.slice(i, i + 7));
    const chunked = parser.finish();
    expect(chunked.extrusions.count).toBe(t.extrusions.count);
    expect(Array.from(chunked.extrusions.end)).toEqual(Array.from(t.extrusions.end));
    expect(Array.from(chunked.layerMoves)).toEqual(Array.from(t.layerMoves));
  });

  it("knows Bambu, Prusa and Orca feature names, and calls the rest Other", () => {
    expect(featureId("Outer wall")).toBe(featureId("External perimeter"));
    expect(featureId("internal bridge")).toBe(featureId("Bridge"));
    expect(featureId("Prime tower")).toBe(featureId("Wipe tower"));
    expect(featureId("Custom")).toBe(OTHER_FEATURE);
  });
});

describe("G-code parsing: extrusion and position modes", () => {
  const layer = (body: string) => `; CHANGE_LAYER\n; Z_HEIGHT: 0.2\n; LAYER_HEIGHT: 0.2\n${body}`;

  it("reads absolute extrusion (M82) with G92 resets", () => {
    const t = parseGcode(`M82\nG92 E0\n${layer("G1 X0 Y0 Z.2\nG1 X10 Y0 E1\nG1 X10 Y10 E1\nG1 X20 Y10 E2\nG92 E0\nG1 X30 Y10 E0.5\n")}`);
    // E1 → E1 does not extrude: the second move is a travel.
    expect(t.extrusions.count).toBe(3);
    close(point(t.extrusions.end, 0), [10, 0, 0.2]);
    close(point(t.extrusions.end, 1), [20, 10, 0.2]);
    close(point(t.extrusions.end, 2), [30, 10, 0.2]);
    expect(t.travels.count).toBe(2);
  });

  it("reads relative extrusion (M83): any positive E extrudes, negative E retracts", () => {
    const t = parseGcode(`M83\n${layer("G1 X0 Y0 Z.2\nG1 X10 Y0 E.4\nG1 X10 Y10 E.4\nG1 X0 Y10 E-.8\n")}`);
    expect(t.extrusions.count).toBe(2);
    expect(t.travels.count).toBe(2);
  });

  it("reads relative positions after G91, and absolute again after G90", () => {
    const t = parseGcode(`M83\n${layer("G1 X5 Y5 Z.2\nG91\nG1 X10 E.5\nG1 Y10 E.5\nG90\nG1 X0 Y0 E.5\n")}`);
    close(point(t.extrusions.end, 0), [15, 5, 0.2]);
    close(point(t.extrusions.end, 1), [15, 15, 0.2]);
    close(point(t.extrusions.end, 2), [0, 0, 0.2]);
  });

  it("G91 makes E relative too, until the file has said M82 or M83", () => {
    const t = parseGcode(`G90\n${layer("G1 X0 Y0 Z.2 E5\nG91\nG1 X10 E1\nG1 X10 E1\n")}`);
    // After G91, E1 then E1 again both extrude.
    expect(t.extrusions.count).toBe(2);
  });

  it("keeps relative E across a G91 … G90 pair once M83 is set (Klipper tool change, U1)", () => {
    // From a Snapmaker U1 two-colour slice: "G91 / G1 Z1.5 / G90" wraps the tool change.
    const t = parseGcode(`M83\n${layer("G1 X0 Y0 Z.2\nG91\nG1 Z1.5 F600\nG90\nG1 X10 Y0 E.07973\nG1 X20 Y0 E.07973\nG1 X30 Y0 E.07973\n")}`);
    expect(t.extrusions.count).toBe(3);
  });

  it("keeps absolute E across G91 … G90 once M82 is set", () => {
    const t = parseGcode(`M82\n${layer("G1 X0 Y0 Z.2 E5\nG91\nG1 Z1\nG90\nG1 X10 E6\nG1 X20 E7\n")}`);
    expect(t.extrusions.count).toBe(2);
  });

  it("follows the T number for filament colour", () => {
    const t = parseGcode(`M83\n${layer("G1 X0 Y0 Z.2\nT1\nG1 X10 Y0 E.5\nT0\nG1 X10 Y10 E.5\nT1000\nG1 X0 Y10 E.5\n")}`);
    expect(Array.from(t.extrusions.tool)).toEqual([1, 0, 0]);
    expect(t.tools).toEqual([0, 1]);
  });
});

describe("G-code parsing: arcs", () => {
  const layer = (body: string) => `M83\n; CHANGE_LAYER\n; Z_HEIGHT: 0.2\n; LAYER_HEIGHT: 0.2\nG1 X10 Y0 Z.2\n${body}`;

  it("cuts a counter-clockwise quarter (G3) into short pieces on the circle", () => {
    const t = parseGcode(layer("G3 X0 Y10 I-10 J0 E1\n"));
    const n = t.extrusions.count;
    expect(n).toBeGreaterThan(4);
    for (let i = 0; i < n; i += 1) {
      const [px, py] = point(t.extrusions.end, i);
      expect(Math.hypot(px!, py!)).toBeCloseTo(10, 3);
      // Counter-clockwise from (10, 0) to (0, 10): the first quadrant only.
      expect(px!).toBeGreaterThanOrEqual(-1e-4);
      expect(py!).toBeGreaterThanOrEqual(-1e-4);
    }
    close(point(t.extrusions.end, n - 1), [0, 10, 0.2]);
    // Each piece is the next move in the layer.
    expect(Array.from(t.extrusions.order)).toEqual(Array.from({ length: n }, (_, i) => i + 1));
  });

  it("goes the other way round for clockwise (G2)", () => {
    const t = parseGcode(layer("G2 X0 Y10 I-10 J0 E1\n"));
    const ys = Array.from({ length: t.extrusions.count }, (_, i) => point(t.extrusions.end, i)[1]!);
    // Clockwise from (10, 0) to (0, 10) passes below the x axis: three quarters of a turn.
    expect(Math.min(...ys)).toBeCloseTo(-10, 1);
  });

  it("reads an arc given by its radius", () => {
    const t = parseGcode(layer("G3 X0 Y10 R10 E1\n"));
    const mid = point(t.extrusions.end, Math.floor(t.extrusions.count / 2));
    expect(Math.hypot(mid[0]!, mid[1]!)).toBeCloseTo(10, 2);
  });

  it("draws Bambu's spiral lift (a closed helix with no E) as a rising travel", () => {
    const t = parseGcode(layer("G17\nG3 Z.6 I-1.2 J.2 P1 F60000\n"));
    expect(t.extrusions.count).toBe(0);
    expect(t.travels.count).toBeGreaterThan(8);
    const last = point(t.travels.end, t.travels.count - 1);
    close(last, [10, 0, 0.6]);
    // It went round: some point is well away from the start.
    const far = Math.max(...Array.from({ length: t.travels.count }, (_, i) => Math.hypot(point(t.travels.end, i)[0]! - 10, point(t.travels.end, i)[1]!)));
    expect(far).toBeGreaterThan(2);
  });
});

describe("time and filament per layer", () => {
  it("adds up each layer's plastic and fits the times to the slicer's", () => {
    const t = parseGcode(BAMBU);
    expect(t.layerSeconds.length).toBe(t.layerZ.length);
    expect(t.layerFilament.length).toBe(t.layerZ.length);
    // Layer 1 feeds .8 (unretract) + .5 + .5 + .5 mm before the wipe.
    expect(t.layerFilament[0]).toBeGreaterThan(2.2);
    const sum = t.layerSeconds.reduce((a, b) => a + b, 0);
    // "model printing time: 26m 23s" is what the layers take.
    expect(sum).toBeCloseTo(26 * 60 + 23, 0);
    const features = t.featureSeconds.reduce((a, b) => a + b, 0);
    expect(features).toBeGreaterThan(0);
    expect(features).toBeLessThanOrEqual(sum + 1e-3);
    expect(t.toolFilament.reduce((a, b) => a + b, 0)).toBeCloseTo(t.layerFilament.reduce((a, b) => a + b, 0), 4);
  });

  it("fits to M73's minutes left as the first layer starts", () => {
    const t = parseGcode(["; CHANGE_LAYER", "; Z_HEIGHT: 0.2", "M73 P0 R10", "G1 X0 Y0 F600", "G1 X10 Y0 E1", "; CHANGE_LAYER", "; Z_HEIGHT: 0.4", "G1 X10 Y20 E2", ""].join("\n"));
    expect(t.layerSeconds[0]! + t.layerSeconds[1]!).toBeCloseTo(600, 0);
    // The second layer is twice as long at the same speed.
    expect(t.layerSeconds[1]! / t.layerSeconds[0]!).toBeCloseTo(2, 1);
  });
});
