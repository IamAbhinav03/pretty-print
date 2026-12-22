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
import { WobbleFilter } from "./wobble";

/*
 * The frame around every signed-in page: the ink-navy sidebar on the left
 * (pages at the top, you at the bottom), the dotted page on the right with
 * its background drawing, and your buddy walking along the bottom.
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

/** The hand-drawn line under the page you are on. It draws itself in. */
function HereLine({ slim }: { slim: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 100 10" preserveAspectRatio="none" className={`pointer-events-none absolute overflow-visible ${slim ? "bottom-[3px] left-1/2 h-[6px] w-7 -translate-x-1/2" : "-bottom-[5px] left-[-2px] h-[7px] w-[calc(100%+4px)]"}`}>
      <path d="M2 6.5C22 3 40 8 60 5.2S88 3.6 98 6" pathLength={1} fill="none" stroke="var(--color-flame)" strokeWidth={slim ? 3.2 : 3.4} strokeLinecap="round" className="draw-in" style={{ ["--draw-time" as string]: "520ms", ["--draw-delay" as string]: "80ms" }} />
    </svg>
  );
}

function Item({ item, slim }: { item: NavItem; slim: boolean }) {
  // Worked out here, not by NavLink: in slim mode a tooltip wraps the link and
  // merges props onto it, which would turn a className function into text.
  const isActive = useMatch({ path: item.to, end: Boolean(item.end) }) != null;
  const link = (
    <NavLink
      to={item.to}
      end={item.end}
      className={`swipe wiggle-on-hover relative flex h-10 items-center gap-3 font-semibold transition-colors ${slim ? "justify-center px-0" : "px-3"} ${
        isActive ? "text-white [--swipe:var(--color-night-2)]" : "text-white/70 [--swipe:rgb(255_210_63/0.2)] hover:text-white"
      }`}
    >
      <PixelIcon name={item.icon} size={18} className={`wiggle ${isActive ? "text-flame" : ""}`} />
      {!slim && (
        <span className="relative flex-1 text-[0.93rem]">
          <span className="relative inline-block">
            {item.label}
            {isActive && <HereLine slim={false} key={item.to} />}
          </span>
        </span>
      )}
      {!slim && item.count != null && item.count > 0 && (
        <span className={`tnum rounded-[6px_3px_6px_4px/4px_6px_3px_6px] px-1.5 py-0.5 font-mono text-[0.72rem] ${isActive ? "bg-flame text-ink" : "bg-white/10 text-white/80"}`}>{item.count}</span>
      )}
      {slim && isActive && <HereLine slim key={item.to} />}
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
          <button type="button" onClick={onLogout} aria-label="Log out" className="grid size-10 place-items-center rounded-[9px_4px_8px_5px/5px_8px_4px_9px] text-white/70 hover:bg-white/[0.08] hover:text-white">
            <PixelIcon name="logout" size={18} />
          </button>
        </Tip>
      </div>
    );
  }
  return (
    <div className="px m-3 bg-night-2 p-3 [--px-c:#4a4388] [--px-d:4px] [--px-dc:rgb(0_0_0/0.25)] [--px-r:12px]">
      <div className="flex items-center gap-3">
        <span className="px grid size-14 flex-none -rotate-2 place-items-center bg-night-3 [--px-c:var(--color-flame)] [--px-r:10px]">
          <Creature seed={me.id} size={48} />
        </span>
        <div className="min-w-0">
          <div className="truncate font-semibold text-white">{me.name}</div>
          <div className="mt-0.5 flex items-center gap-2 text-[0.78rem] text-white/60">
            <span className={me.role === "admin" ? "font-semibold text-flame" : ""}>{me.role === "admin" ? "Admin" : "Member"}</span>
            <span className="font-mono">{me.code}</span>
          </div>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 border-t-2 border-dashed border-white/15 pt-3">
        <Switch dark on={me.buddyOn} onChange={onBuddy} label="Buddy" />
        <Button kind="dark" size="s" icon="logout" onClick={onLogout}>
          Log out
        </Button>
      </div>
    </div>
  );
}

/** A wobbly marker line down the sidebar's edge, where it meets the page. */
function SideEdge() {
  return (
    <svg aria-hidden viewBox="0 0 6 400" preserveAspectRatio="none" className="pointer-events-none absolute inset-y-0 -right-[3px] h-full w-[6px] overflow-visible">
      <path d="M3 0C1.4 40 4.6 80 3 120S1.2 200 3.2 250S4.6 340 2.6 400" fill="none" stroke="var(--color-flame)" strokeWidth={3} strokeLinecap="round" />
    </svg>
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
      <nav aria-label="Pages" className={`flex flex-1 flex-col gap-1 overflow-y-auto ${slim ? "px-2" : "px-3"} pt-2`}>
        {nav.everyone.map((item) => (
          <Item key={item.to} item={item} slim={slim} />
        ))}
        {nav.admin.length > 0 && (
          <>
            <div className={`mb-1 mt-5 flex items-center gap-2 font-hand text-[0.9rem] text-white/50 ${slim ? "justify-center" : "px-3"}`}>
              {slim ? (
                <svg aria-hidden viewBox="0 0 24 8" className="h-2 w-6 text-white/30" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
                  <path d="M2 5Q6 1.5 10 4.5T18 4Q20.5 2.6 22 3.8" />
                </svg>
              ) : (
                <>
                  Admin
                  <svg aria-hidden viewBox="0 0 60 8" preserveAspectRatio="none" className="h-2 flex-1 text-white/20" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
                    <path d="M2 4.5Q12 2 22 4.2T42 4Q52 2.6 58 4.4" />
                  </svg>
                </>
              )}
            </div>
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
      <WobbleFilter />
      {/* Wide screens: full sidebar. Middling: icons only. */}
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[248px] bg-night nav:block">
        <SideEdge />
        {sidebar(false)}
      </aside>
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[72px] bg-night sm:block nav:hidden">
        <SideEdge />
        {sidebar(true)}
      </aside>

      {/* Phones: a top bar and tabs along the bottom. */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between bg-night px-4 shadow-[0_3px_0_0_var(--color-flame)] sm:hidden">
        <Logo tone="dark" withName size={24} />
        <button type="button" onClick={onLogout} className="flex items-center gap-2 text-[0.84rem] font-semibold text-white/80">
          <Creature seed={me.id} size={32} still />
          Log out
        </button>
      </header>
      <nav aria-label="Pages" className="fixed inset-x-0 bottom-0 z-20 flex h-16 bg-night shadow-[0_-3px_0_0_var(--color-flame)] sm:hidden">
        {[...nav.everyone, ...nav.admin].map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `relative flex flex-1 flex-col items-center justify-center gap-1 text-[0.68rem] font-semibold ${isActive ? "text-white" : "text-white/60"}`}>
            {({ isActive }) => (
              <>
                <PixelIcon name={item.icon} size={18} className={isActive ? "text-flame" : ""} />
                <span className="relative">
                  {item.label}
                  {isActive && <HereLine slim={false} key={item.to} />}
                </span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <main className="ground relative min-h-dvh overflow-x-clip pb-16 sm:ml-[72px] sm:pb-0 nav:ml-[248px]">{children}</main>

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
