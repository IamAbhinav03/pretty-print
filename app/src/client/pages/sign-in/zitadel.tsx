import { ButtonLink } from "@client/ui/button";
import { Creature } from "@client/ui/creature";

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
 */
export default function ZitadelSignIn({ next, ranOut, error }: { next: string; ranOut: boolean; error: string | null }) {
  const problem = error ? (PROBLEM[error] ?? PROBLEM.failed) : null;
  return (
    <SignInFrame>
      <SignInCard>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="font-hand text-[clamp(1.8rem,3.4vw,2.4rem)] leading-tight">Who's printing today?</h1>
            {ranOut && !problem && <p className="mt-1.5 font-semibold text-oops">Your sign-in ran out. Sign in again.</p>}
            {problem && (
              <p role="alert" className="mt-1.5 font-semibold text-oops">
                {problem}
              </p>
            )}
            <p className="mt-1.5 text-quiet">Sign in with your makerspace account: your Ashoka Google account, or your email and password.</p>
          </div>
          <span className="grid size-14 flex-none place-items-center bg-well">
            <Creature seed="sign-in" size={56} pose="idle" />
          </span>
        </div>
        <ButtonLink href={`/api/auth/login?next=${encodeURIComponent(next)}`} kind="main" size="l" icon="lock" wide className="mt-6">
          Sign in
        </ButtonLink>
      </SignInCard>
    </SignInFrame>
  );
}
