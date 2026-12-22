import { motion } from "motion/react";
import type { ReactNode } from "react";

import { random, seedOf } from "@client/lib/sketch";

import { Sketch } from "./sketch";

/** A sheet of paper, dropped a little crooked. Cards in a list pass their `index` so they land one after another. */
export function PaperCard({ seed, index = 0, straight, fill, className = "", children }: { seed: string | number; index?: number; /** No tilt: for big panels and forms. */ straight?: boolean; /** Colour it in, for a card that is picked. */ fill?: string; className?: string; children: ReactNode }) {
  const number = typeof seed === "number" ? seed * 7919 : seedOf(seed);
  const tilt = straight ? 0 : (random(number)() - 0.5) * 1.6;
  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: -26, rotate: tilt * 5 }}
      animate={{ opacity: 1, y: 0, rotate: tilt }}
      exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.15 } }}
      transition={{ type: "spring", stiffness: 280, damping: 22, delay: Math.min(index, 8) * 0.045 }}
      className="min-w-0"
    >
      <Sketch seed={number} radius={22} lineWidth={3.4} fill={fill} streaky={false} className={`h-full ${className}`} boil="never">
        {children}
      </Sketch>
    </motion.div>
  );
}

/** Nothing here, or nothing yet: Loopy (or any drawing), a line, and what to do about it. */
export function Empty({ picture, title, children }: { picture: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-[30rem] flex-col items-center gap-4 py-14 text-center">
      {picture}
      <h2 className="text-[1.9rem]">{title}</h2>
      {children && <div className="flex flex-col items-center gap-5 text-[1.08rem]">{children}</div>}
    </div>
  );
}
