import type { ReactNode } from "react";

import { Logo } from "@client/ui/pixel/logo";
import { Backdrop } from "@client/ui/scene/backdrop";

/**
 * The sign-in pages' ground: the theme's own page, light paper on a light
 * theme and the workshop at night on a dark one (Backdrop follows the theme).
 * The logo sits in the top-left corner; the card sits in the middle, clear
 * of the scene along the bottom.
 */
export function SignInFrame({ wide, children }: { wide?: boolean; children: ReactNode }) {
  return (
    <div className="ground relative isolate min-h-dvh overflow-hidden">
      <Backdrop scene="signin" />
      <header className="absolute left-5 top-5 z-10 sm:left-8 sm:top-7">
        <Logo withName size={32} />
      </header>
      <main className="relative flex min-h-dvh items-center justify-center px-5 pb-[clamp(7rem,25vw,23rem)] pt-20 sm:px-8">
        <div className={`w-full min-w-0 ${wide ? "max-w-[60rem]" : "max-w-[31rem]"}`}>{children}</div>
      </main>
    </div>
  );
}

/** The paper card a sign-in step sits on. */
export function SignInCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`px px-card p-6 [--px-d:5px] [--px-dc:var(--color-flame)] sm:p-8 ${className}`}>{children}</div>;
}
