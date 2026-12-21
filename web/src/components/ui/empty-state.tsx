import type { ReactNode } from "react";

/** A quiet, dashed panel that says what is true and offers the one next step. */
export function EmptyState({
  title,
  children,
  action,
  mark,
  className = "",
}: {
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  /** A small illustration or glyph above the title. */
  mark?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-panel border-[3px] border-dashed border-ink-3 bg-cream-2 px-[24px] py-[40px] text-center ${className}`}
    >
      {mark && <div className="mb-[14px] flex justify-center">{mark}</div>}
      <p className="m-0 font-display text-[24px] leading-tight text-ink">{title}</p>
      {children && (
        <div className="mx-auto mt-[10px] max-w-[52ch] text-[15.5px] leading-[1.55] text-ink-2">{children}</div>
      )}
      {action && <div className="mt-[20px] flex flex-wrap justify-center gap-[10px]">{action}</div>}
    </div>
  );
}
