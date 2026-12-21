"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { useToast } from "@/components/ui";

/** Says "sent" once after a submit, then drops ?sent=1 so a reload doesn't repeat it. */
export function SentToast({ reference }: { reference: string }) {
  const { toast } = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const shown = useRef(false);

  useEffect(() => {
    if (shown.current) return;
    shown.current = true;
    toast(`${reference} is in the queue. An admin will look it over.`, { tone: "good" });
    router.replace(pathname, { scroll: false });
  }, [reference, toast, router, pathname]);

  return null;
}
