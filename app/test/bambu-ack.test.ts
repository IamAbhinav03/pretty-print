import { describe, expect, it } from "vitest";

import { DEV_MODE_HELP, ackError, ackSucceeded } from "@server/bambu/ack";
import type { Ack, PrinterLink } from "@server/bambu/link";
import { sendCommand } from "@server/bambu/send";
import { goHome } from "@server/bambu/toolhead";

describe("ackSucceeded", () => {
  it("takes newer firmware's upper-case answer as success", () => {
    expect(ackSucceeded({ result: "SUCCESS", reason: "SUCCESS" })).toBe(true);
  });

  it("takes older firmware's lower-case answer as success", () => {
    expect(ackSucceeded({ result: "success" })).toBe(true);
    expect(ackSucceeded({ result: "Success", errCode: 0 })).toBe(true);
  });

  it("takes success in the reason alone", () => {
    expect(ackSucceeded({ result: "", reason: "success" })).toBe(true);
  });

  it("refuses a failure, and any non-zero err_code", () => {
    expect(ackSucceeded({ result: "FAILED", reason: "busy", errCode: 83935249 })).toBe(false);
    expect(ackSucceeded({ result: "fail" })).toBe(false);
    expect(ackSucceeded({ result: "SUCCESS", reason: "SUCCESS", errCode: 50364437 })).toBe(false);
  });
});

describe("ackError", () => {
  it("gives the printer's reason and code", () => {
    expect(ackError({ result: "FAILED", reason: "printer is busy", errCode: 83935249 }, "start the print").message).toBe(
      "The printer would not start the print: printer is busy (83935249).",
    );
  });

  it("does not echo SUCCESS as a reason", () => {
    expect(ackError({ result: "FAILED", reason: "SUCCESS", errCode: 7 }, "pause").message).toBe("The printer would not pause (7).");
  });

  it("says to turn on Developer Mode for unsigned commands", () => {
    for (const errCode of [84033543, 84033545, 84033548]) {
      expect(ackError({ result: "failed", errCode }, "stop").message).toBe(DEV_MODE_HELP);
    }
    expect(ackError({ result: "failed", reason: "verify failed" }, "stop").message).toBe(DEV_MODE_HELP);
    expect(ackError({ result: "failed", reason: "need sign" }, "stop").message).toBe(DEV_MODE_HELP);
    expect(ackError({ result: "failed", errCode: 84033549 }, "stop").message).not.toBe(DEV_MODE_HELP);
  });
});

describe("the commands use the ack check", () => {
  /** A printer link that records what it was told and answers with `ack`. */
  const fakeLink = (ack: Ack | null, commandsAllowed: boolean | null = true) => {
    const sent: Array<{ command: string; fields: Record<string, unknown> }> = [];
    const link = {
      state: { commandsAllowed },
      command: async (command: string, fields: Record<string, unknown> = {}) => {
        sent.push({ command, fields });
        return ack;
      },
    } as unknown as PrinterLink;
    return { link, sent };
  };

  it("sends the head home with one G-code line, as Bambu Studio does", async () => {
    const { link, sent } = fakeLink({ result: "SUCCESS", reason: "SUCCESS" });
    await goHome(link);
    expect(sent).toEqual([{ command: "gcode_line", fields: { param: "G28 \n" } }]);
  });

  it("takes an upper-case SUCCESS, or silence, as done, and says why on a no", async () => {
    await expect(sendCommand(fakeLink({ result: "SUCCESS", reason: "SUCCESS" }).link, "pause")).resolves.toBeUndefined();
    await expect(sendCommand(fakeLink(null).link, "stop")).resolves.toBeUndefined();
    await expect(sendCommand(fakeLink({ result: "FAILED", reason: "busy", errCode: 5 }).link, "resume")).rejects.toThrow("The printer would not resume: busy (5).");
    await expect(goHome(fakeLink({ result: "success" }, false).link)).rejects.toThrow(DEV_MODE_HELP);
  });
});
