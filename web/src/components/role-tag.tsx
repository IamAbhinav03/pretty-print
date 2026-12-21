import { toggleRole } from "@/app/actions/role";
import type { Role } from "@/lib/role";

/**
 * Test mode only: the tag says who you are acting as, and clicking it
 * switches. Goes away when real sign-in arrives.
 */
export function RoleTag({ role }: { role: Role }) {
  const other = role === "admin" ? "user" : "admin";
  return (
    <form action={toggleRole} className="flex items-center gap-[10px]">
      <span className="hidden font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-cream-3 sm:inline">
        Test mode
      </span>
      <button
        type="submit"
        title={`Test mode: click to switch role (to ${other})`}
        aria-label={`Acting as ${role}. Switch to ${other}.`}
        className={`stamp flex items-center gap-[8px] rounded-chip border-[3px] border-ink px-[14px] py-[6px] font-mono text-[12.5px] font-bold uppercase tracking-[0.1em] ${
          role === "admin" ? "bg-cherry-dk text-cream hover:bg-[#9c1d1a]" : "bg-aqua text-ink hover:bg-aqua-wash"
        }`}
      >
        <span>{role}</span>
        <span aria-hidden className="text-[14px] leading-none">
          ⇄
        </span>
      </button>
    </form>
  );
}
