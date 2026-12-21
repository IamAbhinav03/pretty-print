"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

/**
 * A dialog on the native <dialog> element: the browser handles the focus
 * trap, Escape and returning focus to whatever opened it. Clicking the dimmed
 * backdrop closes it too.
 */
export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  /** Usually the action buttons, right-aligned. */
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const width = { sm: "420px", md: "560px", lg: "820px" }[size];

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
      style={{ width: `min(${width}, calc(100vw - 32px))` }}
      className="m-auto max-h-[calc(100vh-48px)] overflow-visible border-0 bg-transparent p-0 text-ink backdrop:bg-ink/55 open:ppp-in"
    >
      <div className="flex max-h-[calc(100vh-56px)] flex-col overflow-hidden rounded-panel border-[3px] border-ink bg-porcelain shadow-stamp-lg">
        <header className="layers flex items-center justify-between gap-[12px] border-b-[3px] border-ink bg-sun px-[20px] py-[10px]">
          <h2 id={titleId} className="m-0 font-display text-[19px] leading-tight">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-[34px] w-[34px] flex-none items-center justify-center rounded-full border-2 border-ink bg-porcelain font-mono text-[16px] font-bold hover:bg-cream-2"
          >
            ×
          </button>
        </header>
        <div className="overflow-auto p-[20px] text-[15.5px] leading-[1.55]">{children}</div>
        {footer && (
          <footer className="flex flex-wrap items-center justify-end gap-[10px] border-t-2 border-dashed border-rule px-[20px] py-[14px]">
            {footer}
          </footer>
        )}
      </div>
    </dialog>
  );
}
