import { motion } from "motion/react";
import { NavLink, Link, useNavigate } from "react-router";

import { HOME, useMe, useSwitchRole } from "@client/lib/data";

import { Squiggle } from "./doodles";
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

export function TopBar() {
  const { data: me } = useMe();
  const role = me?.role ?? "user";
  return (
    <header className="mx-auto flex w-full max-w-[96rem] flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 pt-4 sm:gap-x-6 sm:px-7">
      <Link to={HOME[role]} className="press flex items-center gap-2 text-ink no-underline">
        <img src="/icon.svg" alt="" className="size-[42px] sm:size-[50px]" />
        <span className="text-[1.35rem] font-extrabold leading-none sm:text-[1.65rem]" style={{ fontVariationSettings: '"INFM" 100, "BNCE" 34' }}>
          Pretty Print
        </span>
      </Link>
      <nav aria-label="Main" className="order-last flex w-full gap-6 sm:order-none sm:w-auto sm:flex-1 sm:pl-4">
        {PLACES[role].map((place) => (
          <NavLink key={place.to} to={place.to} end={place.to === "/"} className="group relative flex min-h-[44px] items-center text-[1.14rem] font-bold text-ink no-underline">
            {({ isActive }) => (
              <>
                {place.label}
                <span className={`absolute inset-x-0 bottom-0 origin-left transition-transform duration-200 ${isActive ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100"}`}>
                  <Squiggle />
                </span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <RoleSwitch />
    </header>
  );
}

/** Test mode: no login yet, so whoever is here says which side they are on. */
function RoleSwitch() {
  const { data: me } = useMe();
  const change = useSwitchRole();
  const go = useNavigate();
  const role = me?.role ?? "user";
  const next = role === "admin" ? "user" : "admin";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={role === "admin"}
      aria-label="Admin side"
      disabled={change.isPending}
      onClick={() => change.mutate(next, { onSuccess: () => go(HOME[next]) })}
      className="press flex min-h-[44px] items-center gap-2.5 border-0 bg-transparent p-0 font-bold"
    >
      Admin
      <Sketch as="span" shape="pill" fill={role === "admin" ? "var(--color-tomato)" : undefined} streaky={false} className="flex h-[32px] w-[60px] items-center px-[5px]" style={{ justifyContent: role === "admin" ? "flex-end" : "flex-start" }}>
        <motion.span layout transition={{ type: "spring", stiffness: 500, damping: 26 }} className="block size-[22px]">
          <svg viewBox="0 0 24 24" className="block size-full overflow-visible">
            <path d="M12 1.500C19 1.200 22.800 6 22.500 12C22.300 19 18 22.700 12 22.500C5 22.300 1.300 18 1.500 12C1.700 5 6 1.800 12 1.500Z" fill="#fff" stroke="var(--color-ink)" strokeWidth={3} />
            <path d="M8.500 9.500V11M15.500 9.500V11M8 15Q12 18.500 16 15" fill="none" stroke="var(--color-ink)" strokeWidth={2.4} strokeLinecap="round" />
          </svg>
        </motion.span>
      </Sketch>
    </button>
  );
}
