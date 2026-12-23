import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";

import { RequestError, useCodeSignIn, useForgotPassword, usePasswordSignIn } from "@client/lib/api";
import { Button } from "@client/ui/button";
import { Creature } from "@client/ui/creature";
import { TextField } from "@client/ui/fields";

import { SignInCard, SignInFrame } from "./frame";

type Step = "password" | "code" | "forgot" | "sent";

/**
 * Email and password, checked by Zitadel behind the app. Then, for people who
 * turned it on, the six-digit code from their authenticator app.
 */
export default function PasswordSignIn({ next, ranOut }: { next: string; ranOut: boolean }) {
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

        {step === "password" && (
          <form className="mt-6 flex flex-col gap-4" onSubmit={submitPassword} noValidate>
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
