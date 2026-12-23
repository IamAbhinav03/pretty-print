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
export default function ZitadelSignIn({ next, ranOut, error }: { next: string; ranOut: boolean; error: string | null }) {
  const problem = error ? (PROBLEM[error] ?? PROBLEM.failed) : null;
  const notice = problem ?? (ranOut ? "Your sign-in ran out. Sign in again." : null);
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

        <div className="mt-5 flex w-full items-center gap-3 text-[0.8rem] text-faint" aria-hidden>
          <span className="h-px flex-1 bg-rule" />
          with
          <span className="h-px flex-1 bg-rule" />
        </div>
        <ul className="m-0 mt-3 flex list-none flex-wrap justify-center gap-x-5 gap-y-2 p-0 text-[0.88rem] text-quiet">
          <li className="flex items-center gap-1.5">
            <GoogleMark />
            Your Ashoka Google account
          </li>
          <li className="flex items-center gap-1.5">
            <PixelIcon name="user" size={14} />
            Email and password
          </li>
        </ul>
        <p className="m-0 mt-5 text-[0.78rem] text-faint">You sign in on the makerspace's sign-in page, then come straight back.</p>
      </SignInCard>
    </SignInFrame>
  );
}

/** Google's "G", in its four colours. */
function GoogleMark() {
  return (
    <svg aria-hidden viewBox="0 0 48 48" width="14" height="14" className="flex-none">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}
