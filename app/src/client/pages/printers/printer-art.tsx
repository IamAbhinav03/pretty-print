import type { ComponentProps } from "react";

import { lookOf, type Accent, type PrinterLook } from "@shared/printer-look";

import { PrinterArt as Art } from "./art";

/*
 * The printer drawings live in ./art (one base plus parts, in an accent).
 * This keeps the old way of asking for one, by bed, working: the H2C in
 * orange and the P2S in yellow, as they were first drawn.
 */

export { ArtFloor, slotsOf, type Spool } from "./art";

/** The two printers the drawings started with. */
type PrinterId = "H2C" | "P2S";

const OLD: Record<PrinterId, { look: PrinterLook; accent: Accent }> = {
  H2C: { look: lookOf("Bambu Lab", "Bambu Lab H2C"), accent: "orange" },
  P2S: { look: lookOf("Bambu Lab", "Bambu Lab P2S"), accent: "yellow" },
};

type ArtProps = ComponentProps<typeof Art>;

export function PrinterArt(props: (Omit<ArtProps, "bed" | "look" | "accent"> & { bed: PrinterId }) | ArtProps) {
  if (typeof props.bed === "string") {
    const { bed, ...rest } = props;
    return <Art {...rest} {...OLD[bed]} />;
  }
  return <Art {...(props as ArtProps)} />;
}
