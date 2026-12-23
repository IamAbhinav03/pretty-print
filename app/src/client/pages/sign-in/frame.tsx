import type { ReactNode } from "react";

import { Logo } from "@client/ui/pixel/logo";
import { Backdrop } from "@client/ui/scene/backdrop";

/**
 * The sign-in pages' ground: the theme's own page, light paper on a light
 * theme and the workshop at night on a dark one (Backdrop follows the theme).
 */
export function SignInFrame({ wide, children }: { wide?: boolean; children: ReactNode }) {
  return (
    <div className="ground relative isolate min-h-dvh overflow-hidden">
      <Backdrop scene="signin" />
      <div className={`relative mx-auto flex min-h-dvh ${wide ? "max-w-[60rem]" : "max-w-[30rem]"} flex-col px-5 pb-[clamp(10rem,24vw,19rem)] pt-10 sm:px-8`}>
        <Logo withName size={32} />
        {children}
      </div>
    </div>
  );
}

/** The paper card a sign-in step sits on. */
export function SignInCard({ children }: { children: ReactNode }) {
  return <div className="px px-card mt-8 p-6 [--px-d:5px] [--px-dc:var(--color-flame)] sm:p-8">{children}</div>;
}
