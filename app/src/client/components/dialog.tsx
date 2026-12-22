import { Dialog as Base } from "radix-ui";
import { useRef, type ReactNode } from "react";

import { Doodle } from "./doodles";
import { Sketch } from "./sketch";

/** A sheet of paper over the page. Escape, the cross or a click outside puts it away. */
export function Dialog({ open, onClose, title, wide, children }: { open: boolean; onClose: () => void; title: string; wide?: boolean; children: ReactNode }) {
  // Our dialogs open from all sorts of places, so remember which one to go back to.
  const from = useRef<HTMLElement | null>(null);
  return (
    <Base.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Base.Portal>
        <Base.Overlay className="fixed inset-0 z-40 grid place-items-center overflow-y-auto bg-ink/55 p-5">
          <Base.Content
            aria-describedby={undefined}
            onOpenAutoFocus={() => {
              from.current = document.activeElement as HTMLElement | null;
            }}
            onCloseAutoFocus={(event) => {
              if (!from.current?.isConnected) return;
              event.preventDefault();
              from.current.focus();
            }}
            className={`pop-in w-full ${wide ? "max-w-[54rem]" : "max-w-[30rem]"} outline-none`}
          >
            <Sketch radius={16} shadow={8} shadowColour="var(--color-pink)" className="p-6 sm:p-9">
              <div className="mb-5 flex items-start justify-between gap-4">
                <Base.Title className="min-w-0 break-words text-[2rem]">{title}</Base.Title>
                <Base.Close aria-label="Close" className="swipe -mr-2 -mt-1 grid size-[44px] flex-none place-items-center border-0 bg-transparent">
                  <Doodle name="cross" size={26} weight={3.2} />
                </Base.Close>
              </div>
              {children}
            </Sketch>
          </Base.Content>
        </Base.Overlay>
      </Base.Portal>
    </Base.Root>
  );
}
