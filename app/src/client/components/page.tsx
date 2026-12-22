import { useEffect, type CSSProperties, type ReactNode } from "react";

import { Scrap, type ScrapName } from "./doodles";
import { TopBar } from "./top-bar";

/** Each area marks its headings with its own highlighter. */
export type Area = "member" | "queue" | "plates" | "printers";

const LOOK: Record<Area, { mark: string; word: string; scraps: [ScrapName, ScrapName] }> = {
  member: { mark: "#b9c3ff", word: "make make make", scraps: ["gear", "spring"] },
  queue: { mark: "#ffd23f", word: "next next next", scraps: ["calipers", "spark"] },
  plates: { mark: "#ffa3c2", word: "plate plate plate", scraps: ["layers", "gear"] },
  printers: { mark: "#7fe3d2", word: "print print print", scraps: ["nozzle", "spring"] },
};

/** A swipe of the area's highlighter. For the one word in a heading that says where you are. */
export const Mark = ({ children }: { children: ReactNode }) => <span className="mark">{children}</span>;

/** A page of the notebook: the top bar, one big heading, and one useful line under it. */
export function Page({
  area,
  title,
  heading,
  lead,
  actions,
  wide,
  children,
}: {
  area: Area;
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
  const { mark, word, scraps } = LOOK[area];
  useEffect(() => {
    document.title = `${title} | Pretty Print`;
  }, [title]);
  return (
    <div style={{ "--mark": mark } as CSSProperties}>
      <TopBar wide={wide} />
      <main className={`relative mx-auto w-full ${wide ? "max-w-[92rem]" : "max-w-[1220px]"} px-4 pb-28 sm:px-7`}>
        {!wide && (
          // In the margins, where there are margins.
          <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 hidden min-[1480px]:block">
            <Scrap name={scraps[0]} colour="var(--color-blue)" turn={-8} className="absolute -right-[84px] top-[120px]" />
            <Scrap name={scraps[1]} colour="var(--color-pink)" turn={7} className="absolute -left-[78px] top-[430px]" />
          </div>
        )}
        {heading && (
          <div className="relative mb-9 pt-9 sm:mb-12 sm:pt-14">
            <div aria-hidden className="pointer-events-none absolute inset-y-0 left-1/2 -z-10 w-screen -translate-x-1/2 [overflow-x:clip]">
              <div className="ghost -ml-[3vw]">{word}</div>
            </div>
            <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
              <div className="min-w-0">
                <h1 className="break-words text-[clamp(2.7rem,6.2vw,4.3rem)]">{heading}</h1>
                {lead && <p className="mt-3.5 max-w-[60ch] text-[1.15rem] text-pencil">{lead}</p>}
              </div>
              {actions}
            </div>
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
