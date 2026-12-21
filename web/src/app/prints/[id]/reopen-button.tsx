"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { reopenJob } from "@/app/actions/queue";
import { Button, useToast } from "@/components/ui";

/** Admin only: put a rejected print back in the queue, e.g. after the member explained. */
export function ReopenButton({ id }: { id: number }) {
  const { toast } = useToast();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await reopenJob(id);
          if (!result.ok) toast(result.error, { tone: "error" });
          else {
            toast("Back in the queue.", { tone: "good" });
            router.refresh();
          }
        })
      }
    >
      {pending ? "Reopening…" : "Put back in the queue"}
    </Button>
  );
}
