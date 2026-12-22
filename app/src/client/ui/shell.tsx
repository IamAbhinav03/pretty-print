import type { ReactNode } from "react";
import { NavLink, useMatch } from "react-router";

import { Button } from "./button";
import { Switch } from "./checkbox";
import { Buddy } from "./creature";
import { Creature } from "./creature";
import { Tip } from "./tabs";
import { PixelIcon, type IconName } from "./pixel/icons";
import { Logo } from "./pixel/logo";
import { Backdrop } from "./scene/backdrop";
import { PageHeader } from "./surface";

/*
 * The frame around every signed-in page: the dark sidebar on the left
 * (pages at the top, you at the bottom), the lavender page on the right
 * with its background drawing, and your buddy walking along the bottom.
 */

export type ShellUser = { id: string; code: string; name: string; role: "admin" | "member"; buddyOn: boolean };
export type Scene = "print" | "queue" | "prints" | "plates" | "printers" | "signin";

type NavItem = { to: string; label: string; icon: IconName; count?: number | null; end?: boolean };

export function navFor(role: ShellUser["role"], counts: { queue?: number | null; review?: number | null } = {}): { everyone: NavItem[]; admin: NavItem[] } {
  return {
    everyone: [
      { to: "/", label: "Print", icon: "nozzle", end: true },
      { to: "/queue", label: "Queue", icon: "queue", count: counts.queue },
    ],
    admin:
      role === "admin"
        ? [
            { to: "/prints", label: "All prints", icon: "table", count: counts.review },
            { to: "/plates", label: "Plates", icon: "plate" },
            { to: "/printers", label: "Printers", icon: "printer" },
          ]
        : [],
  };
}

function Item({ item, slim }: { item: NavItem; slim: boolean }) {
  // Worked out here, not by NavLink: in slim mode a tooltip wraps the link and
  // merges props onto it, which would turn a className function into text.
  const isActive = useMatch({ path: item.to, end: Boolean(item.end) }) != null;
  const link = (
    <NavLink
      to={item.to}
      end={item.end}
      className={`relative flex h-10 items-center gap-3 font-semibold transition-colors ${slim ? "justify-center px-0" : "px-3"} ${
        isActive ? "bg-night-2 text-white" : "text-white/65 hover:bg-white/[0.05] hover:text-white"
      }`}
    >
      {isActive && <span aria-hidden className="absolute inset-y-1.5 left-0 w-[3px] bg-flame" />}
      <PixelIcon name={item.icon} size={18} />
      {!slim && <span className="flex-1 text-[0.93rem]">{item.label}</span>}
      {!slim && item.count != null && item.count > 0 && <span className="tnum bg-white/10 px-1.5 py-0.5 font-mono text-[0.72rem] text-white/80">{item.count}</span>}
      {slim && <span className="sr-only">{item.label}</span>}
    </NavLink>
  );
  return slim ? (
    <Tip text={item.label} side="right">
      {link}
    </Tip>
  ) : (
    link
  );
}

function AccountCard({ me, slim, onBuddy, onLogout }: { me: ShellUser; slim: boolean; onBuddy: (on: boolean) => void; onLogout: () => void }) {
  if (slim) {
    return (
      <div className="flex flex-col items-center gap-2 pb-3">
        <Creature seed={me.id} size={48} />
        <Tip text="Log out" side="right">
          <button type="button" onClick={onLogout} aria-label="Log out" className="grid size-10 place-items-center text-white/70 hover:bg-white/[0.06] hover:text-white">
            <PixelIcon name="logout" size={18} />
          </button>
        </Tip>
      </div>
    );
  }
  return (
    <div className="m-3 bg-night-2 p-3">
      <div className="flex items-center gap-3">
        <span className="grid size-14 flex-none place-items-center bg-night-3">
          <Creature seed={me.id} size={48} />
        </span>
        <div className="min-w-0">
          <div className="truncate font-semibold text-white">{me.name}</div>
          <div className="mt-0.5 flex items-center gap-2 text-[0.78rem] text-white/60">
            <span className={me.role === "admin" ? "text-flame-2" : ""}>{me.role === "admin" ? "Admin" : "Member"}</span>
            <span className="font-mono">{me.code}</span>
          </div>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-3">
        <Switch dark on={me.buddyOn} onChange={onBuddy} label="Buddy" />
        <Button kind="dark" size="s" icon="logout" onClick={onLogout}>
          Log out
        </Button>
      </div>
    </div>
  );
}

export function AppShell({
  me,
  counts,
  onBuddy,
  onLogout,
  children,
}: {
  me: ShellUser;
  counts?: { queue?: number | null; review?: number | null };
  onBuddy: (on: boolean) => void;
  onLogout: () => void;
  children: ReactNode;
}) {
  const nav = navFor(me.role, counts);
  const sidebar = (slim: boolean) => (
    <div className="flex h-full flex-col">
      <div className={`flex h-16 flex-none items-center ${slim ? "justify-center" : "px-4"}`}>
        <Logo tone="dark" withName={!slim} size={slim ? 32 : 28} />
      </div>
      <nav aria-label="Pages" className={`flex flex-1 flex-col gap-0.5 overflow-y-auto ${slim ? "px-2" : "px-3"} pt-2`}>
        {nav.everyone.map((item) => (
          <Item key={item.to} item={item} slim={slim} />
        ))}
        {nav.admin.length > 0 && (
          <>
            <div className={`mb-1 mt-5 text-[0.7rem] font-semibold uppercase tracking-[0.12em] text-white/35 ${slim ? "text-center" : "px-3"}`}>{slim ? "—" : "Admin"}</div>
            {nav.admin.map((item) => (
              <Item key={item.to} item={item} slim={slim} />
            ))}
          </>
        )}
      </nav>
      <AccountCard me={me} slim={slim} onBuddy={onBuddy} onLogout={onLogout} />
    </div>
  );

  return (
    <div className="min-h-dvh bg-ground">
      {/* Wide screens: full sidebar. Middling: icons only. */}
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[248px] bg-night nav:block">{sidebar(false)}</aside>
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[72px] bg-night sm:block nav:hidden">{sidebar(true)}</aside>

      {/* Phones: a top bar and tabs along the bottom. */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between bg-night px-4 sm:hidden">
        <Logo tone="dark" withName size={24} />
        <button type="button" onClick={onLogout} className="flex items-center gap-2 text-[0.84rem] font-semibold text-white/80">
          <Creature seed={me.id} size={32} still />
          Log out
        </button>
      </header>
      <nav aria-label="Pages" className="fixed inset-x-0 bottom-0 z-20 flex h-16 bg-night sm:hidden">
        {[...nav.everyone, ...nav.admin].map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `flex flex-1 flex-col items-center justify-center gap-1 text-[0.68rem] font-semibold ${isActive ? "text-white" : "text-white/55"}`}>
            {({ isActive }) => (
              <>
                <PixelIcon name={item.icon} size={18} className={isActive ? "text-flame-2" : ""} />
                {item.label}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <main className="ground relative min-h-dvh overflow-x-clip pb-24 sm:ml-[72px] sm:pb-0 nav:ml-[248px]">{children}</main>

      {me.buddyOn && (
        <div aria-hidden className="pointer-events-none fixed bottom-16 left-0 right-0 z-[15] h-[110px] sm:bottom-0 sm:left-[72px] nav:left-[248px]">
          <Buddy seed={me.id} />
        </div>
      )}
    </div>
  );
}

/** One page inside the shell: header, content, and its drawing at the foot. */
export function Page({ title, lead, actions, kicker, scene, wide, mono, children }: { title: string; lead?: ReactNode; actions?: ReactNode; kicker?: ReactNode; scene?: Scene; wide?: boolean; /** The title is a code: set it in mono. */ mono?: boolean; children: ReactNode }) {
  return (
    <div className="relative isolate min-h-dvh">
      {scene && <Backdrop scene={scene} />}
      <div className={`mx-auto px-5 pb-[clamp(12rem,26vw,20rem)] pt-8 sm:px-8 lg:px-10 ${wide ? "max-w-[96rem]" : "max-w-[80rem]"}`}>
        <PageHeader title={title} lead={lead} actions={actions} kicker={kicker} mono={mono} />
        {children}
      </div>
    </div>
  );
}
