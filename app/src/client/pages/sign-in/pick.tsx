import { useState } from "react";
import { useNavigate } from "react-router";

import { useAccounts, useSignIn } from "@client/lib/api";
import { Tag } from "@client/ui/badge";
import { Creature } from "@client/ui/creature";
import { SearchField } from "@client/ui/fields";
import { EmptyState } from "@client/ui/scene/empty-state";
import { burst } from "@client/ui/sparks";
import { useToast } from "@client/ui/toast";
import type { Account } from "@shared/api";

import { SignInCard, SignInFrame } from "./frame";

/** Pick who you are. Test mode, only when Zitadel is not set up: there are no passwords. */
export default function PickSignIn({ next: safeNext, ranOut }: { next: string; ranOut: boolean }) {
  const accounts = useAccounts();
  const signIn = useSignIn();
  const toast = useToast();
  const go = useNavigate();
  const [find, setFind] = useState("");
  const [picking, setPicking] = useState<string | null>(null);

  async function pick(account: Account, x: number, y: number) {
    setPicking(account.id);
    burst(x, y);
    try {
      await signIn.mutateAsync(account.code);
      go(safeNext, { replace: true });
    } catch (error) {
      setPicking(null);
      toast.oops(error);
    }
  }

  const q = find.trim().toLowerCase();
  const list = (accounts.data ?? []).filter((a) => !q || a.name.toLowerCase().includes(q) || a.code.toLowerCase().includes(q));
  const admins = list.filter((a) => a.role === "admin");
  const members = list.filter((a) => a.role === "member");

  const group = (title: string, people: Account[]) =>
    people.length > 0 && (
      <section>
        <h2 className="mb-3 text-[0.78rem] font-semibold uppercase tracking-[0.1em] text-quiet">{title}</h2>
        <ul className="m-0 grid list-none grid-cols-1 gap-2.5 p-0 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {people.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                disabled={Boolean(picking)}
                onClick={(e) => void pick(a, e.clientX, e.clientY)}
                className={`px px-card px-card-hover group flex w-full items-center gap-3 p-2.5 pr-3 text-left disabled:cursor-wait ${picking === a.id ? "[--px-c:var(--color-flame)] [--px-b:2px]" : ""}`}
              >
                <span className="grid size-12 flex-none place-items-center bg-well">
                  <Creature seed={a.id} size={48} pose={picking === a.id ? "cheer" : "idle"} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold leading-tight">{a.name}</span>
                  <span className="mt-1 flex items-center gap-1.5">
                    <span className="font-mono text-[0.74rem] text-quiet">{a.code}</span>
                    {a.role === "admin" && <Tag tone="dark">Admin</Tag>}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    );

  return (
    <SignInFrame wide>
        <SignInCard>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="font-hand text-[clamp(1.8rem,3.4vw,2.4rem)] leading-tight">Who's printing today?</h1>
              {ranOut && <p className="mt-1.5 font-semibold text-oops">Your sign-in ran out. Sign in again.</p>}
              <p className="mt-1.5 text-quiet">Pick your account to sign in. These are test accounts for now: there are no passwords yet.</p>
            </div>
            {(accounts.data?.length ?? 0) > 8 && <SearchField value={find} onChange={setFind} placeholder="Find your name" className="w-[16rem] max-w-full" />}
          </div>
          <div className="mt-7 flex flex-col gap-7">
            {accounts.isPending ? (
              <EmptyState art="loading" title="Finding the accounts" />
            ) : accounts.error ? (
              <EmptyState art="error" title="Pretty Print is not answering">
                Give it a moment, then reload the page.
              </EmptyState>
            ) : list.length === 0 ? (
              <EmptyState art="no-results" title="Nobody by that name">
                Try part of your name, or your U- code.
              </EmptyState>
            ) : (
              <>
                {group("Members", members)}
                {group("Admins", admins)}
              </>
            )}
          </div>
      </SignInCard>
    </SignInFrame>
  );
}
