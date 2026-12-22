import { Collapsible } from "radix-ui";
import { useState, type ReactNode } from "react";

import { Doodle } from "./doodles";

/** Things most people never need, folded away under one line. */
export function Fold({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Collapsible.Root open={open} onOpenChange={setOpen}>
      <Collapsible.Trigger className="group flex min-h-[44px] items-center gap-2 border-0 bg-transparent p-0 font-semibold">
        <Doodle name="down" size={18} weight={2.6} className="-rotate-90 transition-transform duration-200 group-data-[state=open]:rotate-0" />
        {label}
      </Collapsible.Trigger>
      <Collapsible.Content className="pop-in pt-3">{children}</Collapsible.Content>
    </Collapsible.Root>
  );
}
