import Link from "next/link";

import { getRole, ROLE_HOME, type Role } from "@/lib/role";
import { Brand } from "./brand";
import { NavLinks, type NavItem } from "./nav-links";
import { RoleTag } from "./role-tag";

const NAV: Record<Role, NavItem[]> = {
  user: [
    { label: "New print", href: "/new" },
    { label: "My prints", href: "/prints" },
  ],
  admin: [
    { label: "Queue", href: "/queue" },
    { label: "Plates", href: "/plates" },
    { label: "Printers", href: "/printers" },
  ],
};

/**
 * The sign over the counter: dark striped bar, lit wordmark, the role's
 * destinations, the role tag; then chrome trim and a checkerboard hairline.
 */
export async function AppHeader() {
  const role = await getRole();
  return (
    <header className="sticky top-0 z-40">
      <div className="on-dark layers border-b-[3px] border-ink bg-ink">
        <div className="mx-auto flex max-w-[1180px] flex-wrap items-center gap-x-[22px] gap-y-[10px] px-[16px] py-[11px] sm:px-[26px]">
          <Link href={ROLE_HOME[role]} aria-label="Pretty Print, home" className="rounded-chip">
            <Brand size={34} />
          </Link>
          <div className="order-3 w-full sm:order-none sm:w-auto sm:flex-1">
            <NavLinks items={NAV[role]} />
          </div>
          <div className="ml-auto">
            <RoleTag role={role} />
          </div>
        </div>
      </div>
      <div aria-hidden className="h-[5px] bg-chrome" />
      <div aria-hidden className="checker h-[8px] border-b-[3px] border-ink" />
    </header>
  );
}
