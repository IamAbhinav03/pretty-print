import { useEffect, type ReactNode } from "react";

import { random } from "@client/lib/sketch";

import { TopBar } from "./top-bar";

/** Each area of the site has its own loud colour. */
export type Area = "sky" | "sun" | "gum" | "mint";

const COLOUR: Record<Area, string> = { sky: "#5ccbff", sun: "#ffd426", gum: "#ff94c8", mint: "#62e0a4" };

/** Big quiet drawings behind the page, in a lighter shade of its colour. */
function Scenery({ area }: { area: Area }) {
  if (area === "sky") {
    return (
      <Backdrop>
        {[
          { x: "4%", y: "17%", s: 1.15, t: 17 },
          { x: "78%", y: "11%", s: 1.5, t: 23 },
          { x: "61%", y: "66%", s: 1, t: 19 },
          { x: "-3%", y: "72%", s: 1.35, t: 26 },
        ].map((c, i) => (
          <svg key={i} viewBox="0 0 170 90" className="absolute overflow-visible" style={{ left: c.x, top: c.y, width: 170 * c.s, animation: `drift ${c.t}s ease-in-out infinite alternate` }}>
            <path d="M34 74C10 76 4 50 26 44C24 20 56 12 68 30C80 8 118 14 118 40C146 34 160 66 136 74C104 79 66 73 34 74Z" fill="#fff" fillOpacity={0.55} />
            <path d="M52 46C54 38 62 36 68 42M96 34C104 32 109 38 108 45" fill="none" stroke="#fff" strokeWidth={5} strokeLinecap="round" />
          </svg>
        ))}
      </Backdrop>
    );
  }
  const rand = random(area.length * 31 + area.charCodeAt(0));
  const mark: Record<Exclude<Area, "sky">, ReactNode> = {
    // little suns, hearts, and leaves
    sun: <path d="M40 24C50 24 56 31 56 40C56 50 49 56 40 56C30 56 24 49 24 40C24 31 31 24 40 24ZM40 4V14M40 66V76M4 40H14M66 40H76M14 14L21 21M59 59L66 66M66 14L59 21M21 59L14 66" />,
    gum: <path d="M40 68C22 54 10 42 13 27C17 13 33 13 40 27C47 13 64 13 67 28C69 42 56 55 40 68Z" />,
    mint: <path d="M14 66C10 34 30 12 66 12C68 46 48 68 14 66ZM14 66Q34 44 50 29" />,
  };
  return (
    <Backdrop>
      {Array.from({ length: 11 }, (_, i) => (
        <svg
          key={i}
          viewBox="0 0 80 80"
          fill="none"
          stroke="#fff"
          strokeOpacity={0.5}
          strokeWidth={6}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="absolute"
          style={{ left: `${((i * 37) % 100) - 3 + rand() * 6}%`, top: `${((i * 23) % 96) + rand() * 5}%`, width: 54 + rand() * 60, rotate: `${rand() * 60 - 30}deg` }}
        >
          {mark[area]}
        </svg>
      ))}
    </Backdrop>
  );
}

const Backdrop = ({ children }: { children: ReactNode }) => (
  <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
    {children}
  </div>
);

/** A page: its colour, its scenery, the top bar and one heading. */
export function Page({ area, title, heading, actions, wide, children }: { area: Area; /** For the browser tab. */ title: string; /** The heading on the page. Leave out when the page draws its own. */ heading?: ReactNode; actions?: ReactNode; wide?: boolean; children: ReactNode }) {
  useEffect(() => {
    document.title = `${title} | Pretty Print`;
    document.body.style.backgroundColor = COLOUR[area];
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", COLOUR[area]);
  }, [area, title]);
  return (
    <>
      <Scenery area={area} />
      <TopBar />
      <main className={`mx-auto w-full ${wide ? "max-w-[96rem]" : "max-w-[74rem]"} px-4 pb-28 pt-4 sm:px-7`}>
        {heading && (
          <div className="mb-7 mt-2 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
            <h1 className="text-[clamp(2.3rem,6vw,3.4rem)]">{heading}</h1>
            {actions}
          </div>
        )}
        {children}
      </main>
    </>
  );
}
