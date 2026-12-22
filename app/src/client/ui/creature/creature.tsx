import { memo, useEffect, useMemo, useState, useSyncExternalStore } from "react";

import { Sprite } from "../pixel/sprite";

import { framesOf, genomeOf, paletteOf, type FrameName, type Pose } from "./genome";

/*
 * Someone's creature. It breathes and blinks on its own unless `still`.
 * Every creature on the page shares one clock, so a table full of them costs
 * one timer, and each keeps its own rhythm so they do not breathe in step.
 */

/* ---------- one clock for everyone ---------- */

const TICK = 1000 / 16;
const listeners = new Set<(now: number) => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function run() {
  if (timer || typeof document === "undefined" || document.hidden || listeners.size === 0) return;
  timer = setInterval(() => {
    const now = performance.now();
    listeners.forEach((l) => l(now));
  }, TICK);
}
function stop() {
  if (timer) clearInterval(timer);
  timer = null;
}
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : run()));
}

/** Call `listener` on every tick of the shared creature clock. */
export function onTick(listener: (now: number) => void): () => void {
  listeners.add(listener);
  run();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) stop();
  };
}

/* ---------- reduced motion ---------- */

const QUERY = "(prefers-reduced-motion: reduce)";
function subscribeMotion(change: () => void) {
  const list = window.matchMedia(QUERY);
  list.addEventListener("change", change);
  return () => list.removeEventListener("change", change);
}
/** True when the person has asked their system for less motion. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}

/* ---------- which frame, when ---------- */

/** A number from a string, for giving each creature its own rhythm. */
function spread(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The first frame of each pose: what shows when nothing moves. */
const RESTING: Record<Pose, FrameName> = { idle: "idle0", walk: "walk1", sleep: "sleep0", hop: "hop", cheer: "cheer", sad: "sad" };

export function frameAt(pose: Pose, now: number, seed: string): FrameName {
  const offset = spread(seed) % 5000;
  const t = now + offset;
  switch (pose) {
    case "idle": {
      // A blink every 3 to 6 seconds, then breathe in and out.
      const every = 3000 + (spread(seed + "blink") % 3000);
      if (t % every < 140) return "blink";
      return t % 1600 < 1000 ? "idle0" : "idle1";
    }
    case "walk":
      return (["walk0", "walk1", "walk2", "walk3"] as const)[Math.floor(t / 125) % 4]!;
    case "sleep":
      return t % 1800 < 900 ? "sleep0" : "sleep1";
    case "cheer":
      return Math.floor(t / 220) % 2 ? "cheer" : "hop";
    case "hop":
      return "hop";
    case "sad":
      return "sad";
  }
}

/** The frame to show now, updating with the clock. */
export function useFrame(seed: string, pose: Pose, still = false): FrameName {
  const reduced = useReducedMotion();
  const quiet = still || reduced;
  const [frame, setFrame] = useState<FrameName>(() => (quiet ? RESTING[pose] : frameAt(pose, performance.now(), seed)));
  useEffect(() => {
    if (quiet) {
      setFrame(RESTING[pose]);
      return;
    }
    setFrame(frameAt(pose, performance.now(), seed));
    return onTick((now) => setFrame(frameAt(pose, now, seed)));
  }, [seed, pose, quiet]);
  return frame;
}

/* ---------- the component ---------- */

export type CreatureProps = {
  /** The person's UID or code. The same seed always draws the same creature. */
  seed: string;
  /** Width and height in px. Multiples of 24 stay perfectly crisp. */
  size?: number;
  pose?: Pose;
  /** Show the resting frame only, for dense lists and tables. */
  still?: boolean;
  /** Read aloud. Left out, the creature is decoration. */
  title?: string;
  /** Face left instead of right. */
  flip?: boolean;
  className?: string;
};

export const Creature = memo(function Creature({ seed, size = 48, pose = "idle", still, title, flip, className = "" }: CreatureProps) {
  const genome = useMemo(() => genomeOf(seed), [seed]);
  const frames = framesOf(genome);
  const palette = useMemo(() => paletteOf(genome), [genome]);
  const frame = useFrame(seed, pose, still);
  return <Sprite grid={frames[frame]} palette={palette} size={size} title={title} flip={flip} className={className} />;
});

/** The made-up name of someone's creature: "Bimo". */
export const creatureName = (seed: string) => genomeOf(seed).name;
