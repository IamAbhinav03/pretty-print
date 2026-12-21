"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { cancelPlate, requeuePlate, retryPlate } from "@/app/actions/plates";
import { Button, useToast } from "@/components/ui";
import type { PlateStatus } from "@/lib/db/schema";

/** Slice again (failed plates) or cancel (failed or not yet sent). */
export function PlateActions({ id, status, printed = false }: { id: number; status: PlateStatus; printed?: boolean }) {
  const { toast } = useToast();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const run = (action: () => Promise<{ ok: boolean; error?: string }>, done: string) =>
    startTransition(async () => {
      const result = await action();
      if (!result.ok) toast(result.error ?? "That did not work.", { tone: "error" });
      else {
        toast(done, { tone: "good" });
        router.refresh();
      }
    });

  if (printed) {
    return (
      <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => requeuePlate(id), "Its prints are back in the queue.")}>
        Put prints back in the queue
      </Button>
    );
  }

  return (
    <span className="flex flex-wrap gap-[8px]">
      {status === "failed" && (
        <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => retryPlate(id), "Slicing again.")}>
          Slice again
        </Button>
      )}
      <Button
        variant="ghost"
        size="sm"
        disabled={pending}
        onClick={() => {
          if (window.confirm("Cancel this plate? Its prints go back to the queue.")) {
            run(() => cancelPlate(id), "Plate cancelled. Its prints are back in the queue.");
          }
        }}
      >
        Cancel plate
      </Button>
    </span>
  );
}
