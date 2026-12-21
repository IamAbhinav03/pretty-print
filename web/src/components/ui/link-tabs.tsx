import Link from "next/link";
import type { ReactNode } from "react";

export type LinkTab = { href: string; label: ReactNode; count?: number; current?: boolean };

/**
 * Tabs that are links, so each view has its own URL and the back button
 * works. The current tab is the sun-filled one sitting on the rule.
 */
export function LinkTabs({ tabs, ariaLabel, className = "" }: { tabs: LinkTab[]; ariaLabel: string; className?: string }) {
  return (
    <nav aria-label={ariaLabel} className={`flex flex-wrap gap-[8px] border-b-[3px] border-ink ${className}`}>
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.current ? "page" : undefined}
          className={`-mb-[3px] inline-flex items-center gap-[8px] rounded-t-card border-[3px] border-ink px-[16px] py-[8px] font-mono text-[13px] font-bold uppercase tracking-[0.06em] no-underline ${
            tab.current ? "border-b-sun bg-sun text-ink" : "border-b-ink bg-cream-2 text-ink-2 hover:bg-porcelain hover:text-ink"
          }`}
        >
          {tab.label}
          {tab.count != null && (
            <span className="rounded-chip border-2 border-ink bg-porcelain px-[7px] text-[11.5px] leading-[1.5] text-ink">
              {tab.count}
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}
