import type { ReactNode } from "react";

/** The page body: centred, 1180px wide, with the house gutters. */
export function Page({ children, narrow = false }: { children: ReactNode; narrow?: boolean }) {
  return (
    <main
      className={`mx-auto w-full ${narrow ? "max-w-[820px]" : "max-w-[1180px]"} px-[16px] pb-[80px] pt-[26px] sm:px-[26px] sm:pt-[35px]`}
    >
      {children}
    </main>
  );
}
