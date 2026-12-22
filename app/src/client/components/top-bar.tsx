import { motion } from "motion/react";
import { NavLink, Link, useNavigate } from "react-router";

import { HOME, useMe, useSwitchRole } from "@client/lib/data";

import { Sketch } from "./sketch";

const PLACES = {
  user: [
    { to: "/", label: "New print" },
    { to: "/prints", label: "My prints" },
  ],
  admin: [
    { to: "/queue", label: "Queue" },
    { to: "/plates", label: "Plates" },
    { to: "/printers", label: "Printers" },
  ],
} as const;

export function TopBar({ wide }: { wide?: boolean }) {
  const { data: me } = useMe();
  const role = me?.role ?? "user";
  return (
    <header className="sticky top-0 z-30 border-b-2 border-ink bg-page/90 backdrop-blur-md">
      <div className={`mx-auto flex min-h-[68px] w-full ${wide ? "max-w-[92rem]" : "max-w-[1220px]"} flex-wrap items-center justify-between gap-x-3 px-4 py-1.5 sm:gap-x-6 sm:px-7`}>
        <Link to={HOME[role]} className="flex items-center gap-2.5 text-ink no-underline">
          <img src="/icon.svg" alt="" className="size-[40px]" />
          <span className="text-[1.28rem] font-extrabold leading-none tracking-[-0.02em]">Pretty Print</span>
        </Link>
        <nav aria-label="Main" className="order-last -mx-3 flex w-[calc(100%+1.5rem)] gap-1 sm:order-none sm:mx-0 sm:ml-auto sm:w-auto">
          {PLACES[role].map((place) => (
            <NavLink key={place.to} to={place.to} end={place.to === "/"} className="swipe flex min-h-[44px] items-center px-3.5 text-[1.03rem] font-semibold text-ink no-underline">
              {place.label}
            </NavLink>
          ))}
        </nav>
        <RoleSwitch />
      </div>
    </header>
  );
}

/** Test mode: no login yet, so whoever is here says which side they are on. */
function RoleSwitch() {
  const { data: me } = useMe();
  const change = useSwitchRole();
  const go = useNavigate();
  const role = me?.role ?? "user";
  const admin = role === "admin";
  const next = admin ? "user" : "admin";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={admin}
      aria-label="Admin side"
      disabled={change.isPending}
      onClick={() => change.mutate(next, { onSuccess: () => go(HOME[next]) })}
      className="flex min-h-[44px] items-center gap-2.5 border-0 bg-transparent p-0 font-semibold sm:border-l-2 sm:border-dashed sm:border-ink/25 sm:pl-6"
    >
      Admin
      <Sketch as="span" shape="pill" fill={admin ? "var(--color-mint)" : "var(--color-shade)"} className="flex h-[28px] w-[52px] items-center px-[5px] transition-colors" style={{ justifyContent: admin ? "flex-end" : "flex-start" }}>
        <motion.span layout transition={{ type: "spring", stiffness: 600, damping: 34 }} className="block size-[18px] rounded-full bg-ink" />
      </Sketch>
    </button>
  );
}
