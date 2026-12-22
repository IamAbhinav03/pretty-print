import type { AfterSave } from "@shared/api";
import { tidyPlateName } from "@shared/plate-name";
import type { PlateStatus } from "@shared/status";

/** One tab of the builder, as far as saving it goes. */
export type TabNow = {
  /** Its plate's code once it has been saved. */
  code: string | null;
  /** That plate as the server last said, if known. */
  plate: { status: PlateStatus; hasFile: boolean; name: string } | null;
  /** Objects or settings changed since it was saved (or loaded, when editing). */
  changed: boolean;
  /** What the name box says. */
  name: string;
};

/**
 * What one press of Save, Slice or Send to print does to a tab's plate:
 *   create  make it (POST /plates)
 *   update  replace it (PUT /plates/:code)
 *   slice   slice it as it is (POST /plates/:code/slice), and send it after with "send"
 *   send    send it as it is (POST /plates/:code/send)
 *   keep    nothing: it is already what was asked
 * `rename` says the name box differs from the plate's name; create and
 * update carry the name, the others rename it on the side.
 */
export type Step = { do: "create" | "update" | "slice" | "send" | "keep"; rename: boolean };

/** Sliced, or not sliced and free to be: a draft, or a plate whose slicing failed. */
const notSliced = (plate: NonNullable<TabNow["plate"]>) => plate.status === "draft" || (plate.status === "failed" && !plate.hasFile);

export function stepFor(tab: TabNow, after: AfterSave): Step {
  if (!tab.code) return { do: "create", rename: false };
  // Changed, or not known yet: send everything, so the server has what is on screen.
  if (!tab.plate || tab.changed) return { do: "update", rename: false };
  const rename = tidyPlateName(tab.name) !== tab.plate.name;
  const { plate } = tab;
  if (after === "save") return { do: "keep", rename };
  if (notSliced(plate)) return { do: "slice", rename };
  // Slicing or sliced already. A demo plate that only pretends to be ready is sliced for real by saving it again.
  if (after === "slice") return plate.status === "slicing" || plate.hasFile ? { do: "keep", rename } : { do: "update", rename: false };
  // Send to print: a ready plate goes as it is. One still slicing, or whose print failed, is saved again to be sliced and sent.
  if (plate.status === "ready" && plate.hasFile) return { do: "send", rename };
  return { do: "update", rename: false };
}
