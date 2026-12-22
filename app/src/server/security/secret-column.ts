import { customType } from "drizzle-orm/pg-core";

import { keyring, open, seal } from "./keyring";

let told = false;

/**
 * A text column holding a secret: sealed on the way into the database,
 * opened on the way out. Only server code sees the plain value; routes
 * answer with "is set" flags or masked text (see routes/printers.ts).
 * A value that can not be opened (the key was lost) reads as empty, so the
 * printer asks for it again instead of the page breaking.
 */
export const secret = customType<{ data: string; driverData: string }>({
  dataType: () => "text",
  toDriver: (value) => (value == null ? value : seal(value, keyring())),
  fromDriver: (value) => {
    if (value == null) return value as unknown as string;
    try {
      return open(value, keyring());
    } catch (error) {
      if (!told) {
        told = true;
        console.error(`[secrets] a saved printer secret could not be opened (${(error as Error).message}). Is APP_ENCRYPTION_KEY the one it was saved with? Enter it again on the printer.`);
      }
      return null as unknown as string;
    }
  },
});
