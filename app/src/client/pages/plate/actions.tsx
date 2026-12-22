import { createContext, useContext, useEffect, type RefObject } from "react";

/*
 * The plate page's buttons live in several cards, each with its own dialog
 * and state. For the right-click menu they say what they can do right now,
 * so the menu presses the very same button logic and nothing is written twice.
 */

export type PlateAct = "slice" | "send" | "retry" | "pause" | "resume" | "stop" | "rename" | "takeApart";
export type Offer = {
  label: string;
  run: () => void;
  /** Why it cannot be used now. */ blocked?: string | null;
};
export type Offers = Partial<Record<PlateAct, Offer>>;

export const PlateActs = createContext<RefObject<Offers> | null>(null);

/** Offer an action to the menu while this card is showing it. Pass null to offer nothing. */
export function useOffer(act: PlateAct, offer: Offer | null) {
  const offers = useContext(PlateActs);
  useEffect(() => {
    const all = offers?.current;
    if (!all) return;
    if (offer) all[act] = offer;
    else delete all[act];
    return () => {
      delete all[act];
    };
  });
}
