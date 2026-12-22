/** The "Before it starts" checks, as the person last left them, kept in this browser per account. */
export type StartChecks = { bedLevelling: boolean; flowCali: boolean; timelapse: boolean };

export const DEFAULT_START_CHECKS: StartChecks = { bedLevelling: true, flowCali: false, timelapse: false };

const keyOf = (userId: string) => `pp:start-checks:${userId}`;

/** What was ticked last time; anything missing or odd falls back to the defaults. */
export function loadStartChecks(userId: string | undefined, storage: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): StartChecks {
  if (!userId || !storage) return DEFAULT_START_CHECKS;
  try {
    const raw = JSON.parse(storage.getItem(keyOf(userId)) ?? "null") as Partial<Record<keyof StartChecks, unknown>> | null;
    if (!raw || typeof raw !== "object") return DEFAULT_START_CHECKS;
    const pick = (k: keyof StartChecks) => (typeof raw[k] === "boolean" ? (raw[k] as boolean) : DEFAULT_START_CHECKS[k]);
    return { bedLevelling: pick("bedLevelling"), flowCali: pick("flowCali"), timelapse: pick("timelapse") };
  } catch {
    return DEFAULT_START_CHECKS;
  }
}

export function saveStartChecks(userId: string | undefined, checks: StartChecks, storage: Pick<Storage, "setItem"> | undefined = globalThis.localStorage) {
  if (!userId || !storage) return;
  try {
    storage.setItem(keyOf(userId), JSON.stringify(checks));
  } catch {
    // Private mode or full storage: it just won't be remembered.
  }
}
