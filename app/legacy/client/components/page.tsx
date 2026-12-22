import { useEffect, type ReactNode } from "react";

import { TopBar } from "./top-bar";

/** A page of the notebook: the top bar, one big heading, and one useful line under it. */
export function Page({
  title,
  heading,
  lead,
  actions,
  wide,
  children,
}: {
  /** For the browser tab. */
  title: string;
  /** Leave out when the page draws its own. */
  heading?: ReactNode;
  /** One line under the heading. */
  lead?: ReactNode;
  /** On the right of the heading. */
  actions?: ReactNode;
  wide?: boolean;
  children: ReactNode;
}) {
  useEffect(() => {
    document.title = `${title} | Pretty Print`;
  }, [title]);
  return (
    <>
      <TopBar wide={wide} />
      <main className={`mx-auto w-full ${wide ? "max-w-[92rem]" : "max-w-[1220px]"} px-4 pb-28 sm:px-7`}>
        {heading && (
          <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5 pb-8 pt-9 sm:pb-9 sm:pt-12">
            <div className="min-w-0">
              <h1 className="break-words text-[clamp(2.1rem,4.4vw,2.9rem)]">{heading}</h1>
              {lead && <p className="mt-2 max-w-[60ch] text-[1.08rem] text-pencil">{lead}</p>}
            </div>
            {actions}
          </div>
        )}
        {children}
      </main>
    </>
  );
}
