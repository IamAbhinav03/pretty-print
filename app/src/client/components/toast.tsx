import { AnimatePresence, motion } from "motion/react";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

import { Loopy, type Mood } from "./loopy";
import { Sketch } from "./sketch";

type Said = { id: number; text: string; mood: Mood };
type Say = {
  /** Good news, or just news. */
  say: (text: string, mood?: Mood) => void;
  /** Something did not work. Takes an error or words. */
  oops: (what: unknown) => void;
};

const Context = createContext<Say | null>(null);

/** Loopy pops up in the corner and says it, then ducks away. */
export function LoopySays({ children }: { children: ReactNode }) {
  const [said, setSaid] = useState<Said | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const count = useRef(0);

  const show = useCallback((text: string, mood: Mood) => {
    clearTimeout(timer.current);
    count.current += 1;
    setSaid({ id: count.current, text, mood });
    timer.current = setTimeout(() => setSaid(null), Math.max(3600, text.length * 75));
  }, []);

  const value = useMemo<Say>(
    () => ({
      say: (text, mood = "cheering") => show(text, mood),
      oops: (what) => show(what instanceof Error ? what.message : String(what), "sad"),
    }),
    [show],
  );

  return (
    <Context.Provider value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-0 z-[60] flex justify-center sm:inset-x-auto sm:left-6 sm:justify-start">
        <AnimatePresence mode="popLayout">
          {said && (
            <motion.div
              key={said.id}
              initial={{ y: 170, rotate: -6 }}
              animate={{ y: 0, rotate: 0 }}
              exit={{ y: 190, transition: { duration: 0.22, ease: "easeIn" } }}
              transition={{ type: "spring", stiffness: 300, damping: 20 }}
              className="flex items-end gap-1"
            >
              <Loopy size={104} mood={said.mood} thread={said.mood === "sad" ? "var(--color-lilac)" : undefined} className="-mb-6 flex-none" />
              <button type="button" onClick={() => setSaid(null)} className="pointer-events-auto mb-9 max-w-[min(20rem,62vw)] border-0 bg-transparent p-0 text-left">
                <Sketch radius={18} boil="never" className="px-4 py-3 font-bold leading-snug">
                  <svg aria-hidden viewBox="0 0 24 20" width={26} height={22} className="absolute -left-[19px] bottom-3 overflow-visible">
                    <path d="M22 2Q10 9 2 17Q12 18 22 15" fill="#fff" stroke="var(--color-ink)" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M23 3.500V13.500" stroke="#fff" strokeWidth={5} />
                  </svg>
                  {said.text}
                </Sketch>
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Context.Provider>
  );
}

export function useLoopy(): Say {
  const value = useContext(Context);
  if (!value) throw new Error("useLoopy needs <LoopySays> above it");
  return value;
}
