"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { label: string; href: string };

/** The header's destinations; the one you are on is lit sun. */
export function NavLinks({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-wrap items-center gap-[6px]">
      {items.map((item) => {
        const current = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={current ? "page" : undefined}
            className={`rounded-chip border-2 px-[14px] py-[7px] font-mono text-[12.5px] font-bold uppercase tracking-[0.08em] transition-colors ${
              current
                ? "border-ink bg-sun text-ink"
                : "border-transparent text-cream hover:border-ink hover:bg-cream-2 hover:text-ink"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
