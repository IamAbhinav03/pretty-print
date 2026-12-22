import { describe, expect, it } from "vitest";

import { DEFAULT_START_CHECKS, loadStartChecks, saveStartChecks } from "@client/pages/plate/start-checks";

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe("start-up checks", () => {
  it("starts from the defaults", () => {
    expect(loadStartChecks("u1", memory())).toEqual(DEFAULT_START_CHECKS);
    expect(loadStartChecks(undefined, memory())).toEqual(DEFAULT_START_CHECKS);
  });

  it("remembers each person's last choice", () => {
    const s = memory();
    saveStartChecks("u1", { bedLevelling: false, flowCali: true, timelapse: true }, s);
    expect(loadStartChecks("u1", s)).toEqual({ bedLevelling: false, flowCali: true, timelapse: true });
    expect(loadStartChecks("u2", s)).toEqual(DEFAULT_START_CHECKS);
  });

  it("ignores anything odd", () => {
    const s = memory();
    s.setItem("pp:start-checks:u1", '{"bedLevelling":"yes","timelapse":true}');
    expect(loadStartChecks("u1", s)).toEqual({ ...DEFAULT_START_CHECKS, timelapse: true });
    s.setItem("pp:start-checks:u1", "not json");
    expect(loadStartChecks("u1", s)).toEqual(DEFAULT_START_CHECKS);
  });
});
