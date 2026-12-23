import { describe, expect, it, vi } from "vitest";
import type { PrinterState } from "../src/shared/printer-state";
import { createPrinterNews } from "../src/server/printer-news";

const state = (over: Partial<PrinterState> = {}) => ({ connection: "online", error: null, gcodeState: "RUNNING", printError: null, subtask: "a", trays: [], percent: 1, ...over }) as unknown as PrinterState;

describe("createPrinterNews", () => {
  it("passes real changes at once and gathers drifting readings", () => {
    vi.useFakeTimers();
    let t = 1_000_000;
    const tell = vi.fn();
    const news = createPrinterNews(tell, 2500, () => t);
    news("p", state()); // first sight counts as a change
    expect(tell).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 5; i++) {
      t += 500;
      news("p", state({ percent: 2 + i }));
    }
    expect(tell).toHaveBeenCalledTimes(2); // one at the 2.5 s mark
    news("p", state({ gcodeState: "PAUSE" }));
    expect(tell).toHaveBeenCalledTimes(3);
    vi.useRealTimers();
  });

  it("sends one trailing message after a burst", () => {
    vi.useFakeTimers();
    let t = 5_000_000;
    const tell = vi.fn();
    const news = createPrinterNews(tell, 2500, () => t);
    news("p", state());
    t += 100;
    news("p", state({ percent: 5 }));
    news("p", state({ percent: 6 }));
    expect(tell).toHaveBeenCalledTimes(1);
    t += 2400;
    vi.advanceTimersByTime(2400);
    expect(tell).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });
});
