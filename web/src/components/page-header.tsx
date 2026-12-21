import type { ReactNode } from "react";

import { Kicker } from "./ui/kicker";

/**
 * The top of a page: stamped kicker, slab title, a line of lead, and the
 * page's main action at the right. `hero` puts it on a sunburst card — use
 * it on at most one page section, since the burst is loud.
 */
export function PageHeader({
  kicker,
  title,
  lead,
  actions,
  hero = false,
}: {
  kicker?: ReactNode;
  title: ReactNode;
  lead?: ReactNode;
  actions?: ReactNode;
  hero?: boolean;
}) {
  const body = (
    <div className="flex flex-wrap items-end justify-between gap-[18px]">
      <div className="max-w-[660px]">
        {kicker && <Kicker>{kicker}</Kicker>}
        <h1 className="m-0 text-[34px] leading-[1.02] text-ink sm:text-[42px]">{title}</h1>
        {lead && <p className="m-0 mt-[10px] text-[16.5px] leading-[1.55] text-ink-2 text-pretty">{lead}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-[10px]">{actions}</div>}
    </div>
  );

  if (!hero) return <div className="mb-[26px]">{body}</div>;
  return (
    <div className="starburst mb-[26px] overflow-hidden rounded-panel border-[3px] border-ink bg-cream-2 shadow-stamp-lg">
      <div className="p-[20px] sm:p-[26px]">{body}</div>
      <div aria-hidden className="checker h-[10px] border-t-[3px] border-ink" />
    </div>
  );
}
