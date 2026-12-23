import { lazy } from "react";
import { Navigate, useSearchParams } from "react-router";

import { useMe, useSignInMode } from "@client/lib/api";
import { EmptyState } from "@client/ui/scene/empty-state";

import { SignInCard, SignInFrame } from "./frame";

// Each in its own chunk: with Zitadel set up, the account picker is never downloaded.
const PickSignIn = lazy(() => import("./pick"));
const ZitadelSignIn = lazy(() => import("./zitadel"));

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
  return mode.data.mode === "zitadel" ? <ZitadelSignIn next={next} ranOut={ranOut} error={params.get("error")} /> : <PickSignIn next={next} ranOut={ranOut} />;
}
