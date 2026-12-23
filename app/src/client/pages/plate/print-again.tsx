import { useNavigate } from "react-router";

import { usePrintAgain } from "@client/lib/api";
import { Button } from "@client/ui/button";
import { cheerBuddy, sadBuddy } from "@client/ui/creature";
import { useToast } from "@client/ui/toast";
import type { PlateView } from "@shared/api";

import { againWords } from "./words";

/**
 * "Print again" on a printed plate: the server makes a new plate just like
 * it (copies still waiting count towards the print, the rest are extras; the slice reused when it can), then its page opens with
 * the send dialog up (?send=1), once it is sliced if it has to be.
 */
export function usePrintAgainFlow() {
  const again = usePrintAgain();
  const toast = useToast();
  const go = useNavigate();
  const start = (plate: Pick<PlateView, "code" | "name">) =>
    again.mutateAsync(plate.code).then(
      ({ plate: made, left, resliced }) => {
        cheerBuddy();
        toast.say(againWords(plate.name, made.name, left, resliced));
        void go(`/plates/${made.code}?send=1`);
      },
      (error: unknown) => {
        sadBuddy();
        toast.oops(error);
      },
    );
  return { start, busy: again.isPending };
}

/** The plate page's button for it. */
export function PrintAgainButton({ plate }: { plate: Pick<PlateView, "code" | "name"> }) {
  const { start, busy } = usePrintAgainFlow();
  return (
    <Button kind="main" icon="refresh" busy={busy && "Copying"} title="Make a new plate just like this one, to print it again" onClick={() => void start(plate)}>
      Print again
    </Button>
  );
}
