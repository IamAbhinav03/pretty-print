import { lazy } from "react";
import { Navigate, useSearchParams } from "react-router";

import { useMe, useSignInMode } from "@client/lib/api";
import { EmptyState } from "@client/ui/scene/empty-state";

import { SignInCard, SignInFrame } from "./frame";

// Each in its own chunk: with Zitadel set up, the account picker is never downloaded.
const PickSignIn = lazy(() => import("./pick"));
const PasswordSignIn = lazy(() => import("./password"));

/** Where to go after signing in: a path on this site, never "//elsewhere.com", "/\\elsewhere.com" or a full address. */
export function safeNext(next: string | null) {
  return next && /^\/(?![/\\])/.test(next) && !next.startsWith("/sign-in") ? next : "/";
}

/** The sign-in page. The server says which kind this install has; only that one is shown. */
export default function SignIn() {
  const me = useMe();
  const mode = useSignInMode();
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const ranOut = params.get("ran-out") === "1";

  // Already signed in: nothing to do here.
  if (me.data) return <Navigate to={next} replace />;
  if (me.isPending || mode.isPending) return null;
  if (mode.error) {
    return (
      <SignInFrame>
        <SignInCard>
          <EmptyState art="error" title="Pretty Print is not answering">
            Give it a moment, then reload the page.
          </EmptyState>
        </SignInCard>
      </SignInFrame>
    );
  }
  return mode.data.mode === "zitadel" ? (
    <PasswordSignIn next={next} ranOut={ranOut} google={mode.data.google ? { problem: GOOGLE_PROBLEM[params.get("google") ?? ""] ?? null } : null} />
  ) : (
    <PickSignIn next={next} ranOut={ranOut} />
  );
}

/** Why a Google sign-in came back without signing in, from ?google= on the way back. */
const GOOGLE_PROBLEM: Record<string, string> = {
  failed: "Signing in with Google did not work. Try again.",
  again: "That Google sign-in was not started here, or took too long. Try again.",
  down: "The sign-in service is not answering. Try again in a minute.",
  unverified: "Google has not confirmed that email address, so it cannot be used here.",
  "no-access": "Your account has no access to Pretty Print yet. Ask an admin to add you.",
};
