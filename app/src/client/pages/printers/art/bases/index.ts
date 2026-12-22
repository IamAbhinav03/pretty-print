import type { ArtBase } from "@shared/printer-look";

import type { Base } from "../types";
import { bambuH2, bambuP2 } from "./bambu";
import { ender } from "./ender";
import { prusa } from "./prusa";
import { snapmaker } from "./snapmaker";
import { voron0, voron2 } from "./voron";

export const BASES: Record<ArtBase, Base> = {
  voron2,
  voron0,
  ender,
  prusa,
  snapmaker,
  "bambu-h2": bambuH2,
  "bambu-p2": bambuP2,
};

/** Each base's build volume in mm, which a printer's own bed is measured against to size it a touch up or down. */
export const REF_MM: Record<ArtBase, number> = {
  voron2: 300,
  voron0: 120,
  ender: 225,
  prusa: 250,
  snapmaker: 270,
  "bambu-h2": 325,
  "bambu-p2": 256,
};
