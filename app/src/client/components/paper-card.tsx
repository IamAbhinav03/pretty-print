import { motion } from "motion/react";
import type { CSSProperties, ReactNode } from "react";

import { random, seedOf } from "@client/lib/sketch";

import { Sketch } from "./sketch";

type CardProps = {
  /** Same seed, same card. */
  seed: string | number;
  /** Place in a list, so cards land one after another. */
  index?: number;
  /** No tilt and no lift: for big panels and forms. */
  straight?: boolean;
  /** What is in the coloured part: on top, or on the left when the card is wide. */
  picture?: ReactNode;
  /** The colour behind the picture (see lib/panel.ts). */
  panel?: string;
  /** Stuck over the lower edge of the picture: a status, usually. */
  sticker?: ReactNode;
  /** A picked card stands on yellow. */
  picked?: boolean;
  /** Classes for the part under the picture. */
  className?: string;
  children: ReactNode;
};

/** A card cut from paper: a picture on a loud colour, and the words under it. */
export function PaperCard({ seed, index = 0, straight, picture, panel = "var(--color-sky)", sticker, picked, className = "", children }: CardProps) {
  const number = typeof seed === "number" ? seed * 7919 : seedOf(seed);
  const tilt = straight ? 0 : (random(number)() - 0.5) * 1.8;
  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 30, rotate: tilt * 2 }}
      animate={{ opacity: 1, y: 0, rotate: 0 }}
      exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.15 } }}
      whileHover={straight ? undefined : { y: -5, x: -3, transition: { type: "spring", stiffness: 420, damping: 26 } }}
      transition={{ type: "spring", stiffness: 240, damping: 26, delay: Math.min(index, 8) * 0.05 }}
      className="@container h-full min-w-0"
    >
      <Sketch seed={number} radius={16} shadow={picked ? 9 : 6} shadowColour={picked ? "var(--color-yellow)" : undefined} cap={picture ? panel : undefined} style={{ "--tilt": `${tilt}deg` } as CSSProperties} className={`flex h-full flex-col ${straight ? "" : "card-lift"} ${picture ? "@2xl:flex-row" : ""}`}>
        {picture && (
          <div data-cap className="relative h-[230px] flex-none @2xl:h-auto @2xl:min-h-[250px] @2xl:w-[46%]">
            {picture}
            {sticker && <div className="absolute -bottom-[20px] left-5 z-10 -rotate-2 @2xl:bottom-6">{sticker}</div>}
          </div>
        )}
        <div className={`min-w-0 flex-1 ${picture && sticker ? "pt-9 @2xl:pt-7" : "pt-6"} px-6 pb-6 ${className}`}>{children}</div>
      </Sketch>
    </motion.div>
  );
}

/** Nothing here, or nothing yet: a drawing, a line, and what to do about it. */
export function Empty({ picture, title, children }: { picture: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-[34rem] flex-col items-center gap-5 py-14 text-center sm:py-20">
      {picture}
      <h2 className="text-[clamp(2rem,5vw,2.9rem)]">{title}</h2>
      {children && <div className="flex flex-col items-center gap-6 text-[1.12rem] text-pencil">{children}</div>}
    </div>
  );
}
