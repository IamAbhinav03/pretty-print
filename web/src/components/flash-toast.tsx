"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { useToast, type ToastTone } from "@/components/ui";

/**
 * A toast that says something once after a redirect (?sent=1, ?new=1…), then
 * drops the query so a reload or a shared link does not repeat it.
 */
export function FlashToast({ message, tone = "good" }: { message: string; tone?: ToastTone }) {
  const { toast } = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const shown = useRef(false);

  useEffect(() => {
    if (shown.current) return;
    shown.current = true;
    toast(message, { tone });
    router.replace(pathname, { scroll: false });
  }, [message, tone, toast, router, pathname]);

  return null;
}
