import type { Ack } from "./link";

/*
 * Reading the printer's reply to a command. Older firmware answers
 * { result: "success" }; newer firmware shouts { result: "SUCCESS",
 * reason: "SUCCESS" }. A non-zero err_code is a failure whatever the words say.
 */

export const DEV_MODE_HELP =
  "The printer rejected the command because it is not in Developer Mode. On the printer: Settings → Network → LAN Only Mode on, then Developer Mode on.";

/** The err_codes the printer gives for a command that was not signed: Developer Mode is off. */
const UNSIGNED = { from: 84033543, to: 84033548 };

const isSuccess = (word: string | undefined) => typeof word === "string" && word.trim().toLowerCase() === "success";

/** Did the printer accept the command? */
export function ackSucceeded(ack: Ack): boolean {
  if (ack.errCode != null && ack.errCode !== 0) return false;
  return isSuccess(ack.result) || isSuccess(ack.reason);
}

/** Why the printer said no, in words fit to show. `what` finishes "The printer would not …". */
export function ackError(ack: Ack, what: string): Error {
  const reason = `${ack.reason ?? ""} ${ack.errCode ?? ""}`;
  if (/verify|sign/i.test(reason) || (ack.errCode && ack.errCode >= UNSIGNED.from && ack.errCode <= UNSIGNED.to)) return new Error(DEV_MODE_HELP);
  const words = ack.reason && !isSuccess(ack.reason) ? ack.reason : "";
  return new Error(`The printer would not ${what}${words ? `: ${words}` : ""}${ack.errCode ? ` (${ack.errCode})` : ""}.`);
}
