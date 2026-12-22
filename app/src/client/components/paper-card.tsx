import { motion } from "motion/react";
import type { ReactNode } from "react";

import { Sheet } from "./sheet";

type CardProps = {
  /** Place in a list, so cards land one after another. */
  index?: number;
  /** Stays put under the pointer: for big panels and forms. */
  straight?: boolean;
  /** What is in the coloured part: on top, or on the left when the card is wide. */
  picture?: ReactNode;
  /** The colour behind the picture (see lib/panel.ts). */
  panel?: string;
  /** In the corner of the picture: a status, usually. */
  sticker?: ReactNode;
  /** A picked card stands on yellow. */
  picked?: boolean;
  /** Classes for the part under the picture. */
  className?: string;
  children: ReactNode;
};

/** A picture on squared paper, and the words under it. */
export function PaperCard({ index = 0, straight, picture, panel = "var(--color-shade)", sticker, picked, className = "", children }: CardProps) {
  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.15 } }}
      whileHover={straight ? undefined : { y: -3, x: -2, transition: { type: "spring", stiffness: 420, damping: 30 } }}
      transition={{ type: "spring", stiffness: 260, damping: 30, delay: Math.min(index, 8) * 0.04 }}
      className="@container h-full min-w-0"
    >
      <Sheet
        radius={14}
        shadow={picked ? 6 : 5}
        shadowColour={picked ? "var(--color-yellow)" : undefined}
        cap={picture ? panel : undefined}
        className={`flex h-full flex-col ${straight ? "" : "card-lift"} ${picture ? "@2xl:flex-row" : ""}`}
      >
        {picture && (
          <div data-cap className="squared relative h-[236px] flex-none @2xl:cap-side @2xl:h-auto @2xl:min-h-[300px] @2xl:w-[46%]">
            {picture}
            {sticker && <div className="absolute left-3.5 top-3.5 z-10">{sticker}</div>}
          </div>
        )}
        <div className={`min-w-0 flex-1 px-5 pb-5 pt-4 @2xl:px-8 @2xl:py-7 ${className}`}>{children}</div>
      </Sheet>
    </motion.div>
  );
}

/** Nothing here, or nothing yet: a drawing, a line, and what to do about it. */
export function Empty({ picture, title, children }: { picture: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-[34rem] flex-col items-center gap-5 py-14 text-center sm:py-20">
      {picture}
      <h2 className="display text-[clamp(1.7rem,4vw,2.2rem)]">{title}</h2>
      {children && <div className="flex flex-col items-center gap-6 text-[1.05rem] text-pencil">{children}</div>}
    </div>
  );
}
