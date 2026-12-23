import { useState } from "react";

import { buttonClass } from "@client/ui/button";
import { Creature } from "@client/ui/creature";
import { PixelIcon } from "@client/ui/pixel/icons";

import { SignInCard, SignInFrame } from "./frame";

/** Why the way back from Zitadel ended here, from ?error= (see routes/sign-in-oidc.ts). */
const PROBLEM: Record<string, string> = {
  failed: "Signing in did not work. Try again.",
  again: "That sign-in was not started here, or took too long. Try again.",
  down: "The sign-in service is not answering. Try again in a minute.",
  denied: "Signing in was cancelled.",
  "no-email": "Your account has no email address, so it cannot be used here. Ask an admin.",
  "email-taken": "Another account here already uses your email. Ask an admin to sort it out.",
};

/**
 * Sign-in when Zitadel is set up: one button to its own login page (Google,
 * password, passkey, whatever it offers), which sends them back signed in.
 * A critter waits on top of the card and cheers when the button is near.
 */
export default function ZitadelSignIn({ next, error }: { next: string; error: string | null }) {
  const problem = error ? (PROBLEM[error] ?? PROBLEM.failed) : null;
  const notice = problem;
  const [eager, setEager] = useState(false);
  const [going, setGoing] = useState(false);
  return (
    <SignInFrame>
      <div className="flex justify-center">
        {/* Perched on the card's top edge. */}
        <Creature seed="pretty-print-sign-in" size={96} pose={going || eager ? "cheer" : "idle"} className="relative z-10 -mb-3" />
      </div>
      <SignInCard className="flex flex-col items-center text-center">
        <h1 className="font-hand text-[clamp(1.8rem,5.4vw,2.4rem)] leading-[1.1]">Who's printing today?</h1>
        <p className="mt-2 max-w-[22rem] text-quiet">Sign in with your makerspace account to send prints and follow them.</p>

        {notice && (
          <p role="alert" className="px mt-5 flex w-full items-start gap-2 bg-back-wash p-3 text-left text-[0.9rem] font-semibold leading-snug text-back-deep [--px-c:var(--color-back)]">
            <PixelIcon name="warning" size={16} className="mt-px flex-none" />
            {notice}
          </p>
        )}

        <a
          href={`/api/auth/login?next=${encodeURIComponent(next)}`}
          onMouseEnter={() => setEager(true)}
          onMouseLeave={() => setEager(false)}
          onFocus={() => setEager(true)}
          onBlur={() => setEager(false)}
          onClick={() => setGoing(true)}
          aria-busy={going || undefined}
          className={`${buttonClass({ kind: "main", size: "l", wide: true })} mt-6`}
        >
          <PixelIcon name="lock" size={22} />
          {going ? "Taking you there…" : "Sign in"}
        </a>

        <p className="m-0 mt-5 text-[0.78rem] text-faint">You sign in on the makerspace's sign-in page, then come straight back.</p>
      </SignInCard>
    </SignInFrame>
  );
}
