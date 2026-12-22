import type { ReactNode } from "react";

import type { Pt } from "@client/ui/scene/ink";
import type { PrinterLook } from "@shared/printer-look";

import type { Doing } from "../words";

export type Spool = {
  colour: string | null;
  /** 0 to 100, when the printer knows. */ remain: number | null;
};

/** What every base and part is told about the printer it draws. */
export type Ctx = {
  /** Prefix for clip paths and gradients, unique to this drawing. */
  id: string;
  look: PrinterLook;
  doing: Doing;
  on: boolean;
  /** Its chamber light and screen are on. */
  lit: boolean;
  printing: boolean;
  /** Printing or paused: the head is over the print. */
  busy: boolean;
  done: boolean;
  /** How tall the print stands, in canvas units (0 when there is none). */
  shown: number;
  /** The accent, as a CSS colour. */
  accent: string;
  /** The colour being printed. */
  thread: string;
  /** The spools on the sides. */
  spools: Array<Spool | null>;
};

/** The head shapes: Bambu's box, a Voron Stealthburner, a fan-faced bed-slinger head. */
export type HeadShape = "box" | "burner" | "fan";

/** Where the parts land on a base. */
export type Anchors = {
  /** The body's box, for the floor shadow and the Zs. */
  span: { x0: number; x1: number; y0: number; y1: number };
  /** Where a box on top sits: its base rests on y. */
  top: { x0: number; x1: number; y: number };
  /** Hook points on the sides, for spool holders. */
  left: Pt;
  right: Pt;
  /** Where side spools' tubes go into the machine. */
  feed: { left: Pt; right: Pt };
  /**
   * The gantry: y is where it is now, home where the base drew it (the base
   * and the head are drawn at home and moved to y). The head runs x0 to x1.
   */
  rail: { y: number; home: number; x0: number; x1: number; cx: number; head: number; pace: number; shape: HeadShape };
  /** The bed's top (where the print's keel stands) now, its middle and width. */
  bed: { cx: number; y: number; w: number };
  /** The window everything inside is seen through, or null on an open machine. */
  chamber: { x: number; y: number; w: number; h: number; d: string } | null;
  /** Where the network cable leaves the machine, and which way it falls. */
  cable: { at: Pt; dir: 1 | -1 };
};

/** A base drawing, in layers so the parts can go between them. */
export type Drawn = {
  anchors: Anchors;
  /** The machine behind what is inside it. */
  back: ReactNode;
  /** Inside the chamber, behind the bed. */
  inside?: ReactNode;
  /** The bed, drawn with its top on y 0; it is moved to anchors.bed.y. */
  bed: ReactNode;
  /** The gantry, drawn at rail.home; it moves with the rail. */
  gantry?: ReactNode;
  /** Shine on the window, over everything inside. */
  glass?: ReactNode;
  /** Over all of it: frame edges, door outlines. */
  front?: ReactNode;
};

export type Base = (ctx: Ctx) => Drawn;
