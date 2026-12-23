import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";

import { RequestError, useCodeSignIn, useForgotPassword, usePasswordSignIn } from "@client/lib/api";
import { Button, buttonClass } from "@client/ui/button";
import { Creature } from "@client/ui/creature";
import { TextField } from "@client/ui/fields";

import { SignInCard, SignInFrame } from "./frame";

type Step = "password" | "code" | "forgot" | "sent";

/**
 * Email and password, checked by Zitadel behind the app. Then, for people who
 * turned it on, the six-digit code from their authenticator app.
 */
export default function PasswordSignIn({ next, ranOut, google }: { next: string; ranOut: boolean; /** Set when Google sign-in is offered; `problem` is why the last try came back. */ google: { problem: string | null } | null }) {
  const go = useNavigate();
  const signIn = usePasswordSignIn();
  const withCode = useCodeSignIn();
  const forgot = useForgotPassword();
  const [step, setStep] = useState<Step>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState<{ text: string; field?: string } | null>(null);

  const fail = (error: unknown) => {
    const field = error instanceof RequestError ? Object.keys(error.fields)[0] : undefined;
    setProblem({ text: error instanceof Error ? error.message : "Something broke on our side. Try again.", field });
  };
  const to = (s: Step) => {
    setProblem(null);
    setStep(s);
  };

  async function submitPassword(e: FormEvent) {
    e.preventDefault();
    setProblem(null);
    try {
      const result = await signIn.mutateAsync({ email: email.trim(), password });
      if ("me" in result) go(next, { replace: true });
      else {
        setPassword("");
        to("code");
      }
    } catch (error) {
      fail(error);
    }
  }

  async function submitCode(e: FormEvent) {
    e.preventDefault();
    setProblem(null);
    try {
      await withCode.mutateAsync({ code: code.replace(/\s/g, "") });
      go(next, { replace: true });
    } catch (error) {
      // The password step ran out (five minutes): start again from the top.
      if (error instanceof RequestError && error.status === 409) {
        setCode("");
        to("password");
      }
      fail(error);
    }
  }

  async function submitForgot(e: FormEvent) {
    e.preventDefault();
    setProblem(null);
    try {
      await forgot.mutateAsync({ email: email.trim() });
      to("sent");
    } catch (error) {
      fail(error);
    }
  }

  const errorFor = (field: string) => (problem && (problem.field === field || (!problem.field && field === "last")) ? problem.text : null);

  return (
    <SignInFrame>
      <SignInCard>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="font-hand text-[clamp(1.8rem,3.4vw,2.4rem)] leading-tight">
              {step === "code" ? "One more step" : step === "forgot" ? "Forgot your password?" : step === "sent" ? "Check your email" : "Who's printing today?"}
            </h1>
            {ranOut && step === "password" && <p className="mt-1.5 font-semibold text-oops">Your sign-in ran out. Sign in again.</p>}
            <p className="mt-1.5 text-quiet">
              {step === "code"
                ? "Type the six-digit code from your authenticator app."
                : step === "forgot"
                  ? "Type your email and we'll send you a link to choose a new one."
                  : step === "sent"
                    ? `If ${email.trim() || "that email"} has an account, a link to choose a new password is on its way.`
                    : "Sign in with your makerspace account."}
            </p>
          </div>
          <span className="grid size-14 flex-none place-items-center bg-well">
            <Creature seed={email.trim().toLowerCase() || "sign-in"} size={56} pose={signIn.isPending || withCode.isPending ? "cheer" : "idle"} />
          </span>
        </div>

        {step === "password" && google && (
          <div className="mt-6 flex flex-col gap-4">
            {google.problem && (
              <p role="alert" className="m-0 font-semibold text-oops">
                {google.problem}
              </p>
            )}
            <a
              href={`/api/session/google?next=${encodeURIComponent(next)}`}
              className={`${buttonClass({ kind: "plain", size: "l", wide: true })} gap-3`}
            >
              <GoogleMark />
              Sign in with Google
            </a>
            <div className="flex items-center gap-3 text-[0.84rem] text-faint" aria-hidden>
              <span className="h-px flex-1 bg-rule" />
              or with your email
              <span className="h-px flex-1 bg-rule" />
            </div>
          </div>
        )}

        {step === "password" && (
          <form className={`${google ? "mt-4" : "mt-6"} flex flex-col gap-4`} onSubmit={submitPassword} noValidate>
            <TextField label="Email" type="email" autoComplete="username" autoFocus required value={email} onChange={(e) => setEmail(e.target.value)} error={errorFor("email")} />
            <TextField label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} error={errorFor("password") ?? errorFor("last")} />
            <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
              <Button kind="ghost" onClick={() => to("forgot")}>
                Forgot password?
              </Button>
              <Button type="submit" kind="main" icon="lock" busy={signIn.isPending && "Checking"} disabled={!email.trim() || !password}>
                Sign in
              </Button>
            </div>
          </form>
        )}

        {step === "code" && (
          <form className="mt-6 flex flex-col gap-4" onSubmit={submitCode} noValidate>
            <TextField
              label="Code"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              maxLength={8}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/[^\d\s]/g, ""))}
              error={errorFor("code") ?? errorFor("last")}
              className="[&_input]:font-mono [&_input]:tracking-[0.3em]"
            />
            <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
              <Button kind="ghost" icon="back" onClick={() => to("password")}>
                Back
              </Button>
              <Button type="submit" kind="main" icon="check" busy={withCode.isPending && "Checking"} disabled={code.replace(/\s/g, "").length < 6}>
                Sign in
              </Button>
            </div>
          </form>
        )}

        {step === "forgot" && (
          <form className="mt-6 flex flex-col gap-4" onSubmit={submitForgot} noValidate>
            <TextField label="Email" type="email" autoComplete="username" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} error={errorFor("email") ?? errorFor("last")} />
            <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
              <Button kind="ghost" icon="back" onClick={() => to("password")}>
                Back
              </Button>
              <Button type="submit" kind="main" icon="send" busy={forgot.isPending && "Sending"} disabled={!email.trim()}>
                Send the link
              </Button>
            </div>
          </form>
        )}

        {step === "sent" && (
          <div className="mt-6 flex justify-end">
            <Button kind="plain" icon="back" onClick={() => to("password")}>
              Back to sign in
            </Button>
          </div>
        )}
      </SignInCard>
    </SignInFrame>
  );
}

/** Google's "G", in its four colours, as their sign-in buttons show it. */
function GoogleMark() {
  return (
    <svg aria-hidden viewBox="0 0 48 48" width="20" height="20" className="flex-none">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}
