import type { PrintOptions } from "@shared/api";

/** What each printer can print with (routes/printers.ts loadOptions). Cleared whenever printers or their profiles change. */
export const optionsCache: { promise: Promise<PrintOptions> | null } = { promise: null };
export const clearOptions = () => {
  optionsCache.promise = null;
};
