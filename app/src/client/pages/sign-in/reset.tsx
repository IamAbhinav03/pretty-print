import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router";

import { RequestError, SIGN_IN_PATH, useResetPassword } from "@client/lib/api";
import { Button, ButtonLink } from "@client/ui/button";
import { TextField } from "@client/ui/fields";

import { SignInCard, SignInFrame } from "./frame";

/** Choose a new password, from the link in the reset email (Zitadel sign-in only). */
export default function ResetPassword() {
  const [params] = useSearchParams();
  const userId = params.get("user") ?? "";
  const code = params.get("code") ?? "";
  const reset = useResetPassword();
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [problem, setProblem] = useState<{ text: string; field?: string } | null>(null);
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password !== again) return setProblem({ text: "The two passwords are not the same.", field: "again" });
    setProblem(null);
    try {
      await reset.mutateAsync({ userId, code, password });
      setDone(true);
    } catch (error) {
      const field = error instanceof RequestError ? Object.keys(error.fields)[0] : undefined;
      setProblem({ text: error instanceof Error ? error.message : "Something broke on our side. Try again.", field });
    }
  }

  const broken = !userId || !code;
  return (
    <SignInFrame>
      <SignInCard>
        <h1 className="font-hand text-[clamp(1.8rem,3.4vw,2.4rem)] leading-tight">{done ? "All set" : broken ? "That link is not whole" : "Choose a new password"}</h1>
        <p className="mt-1.5 text-quiet">
          {done ? "Your new password works now. Sign in with it." : broken ? "Open the link from the email again, or ask for a new one from the sign-in page." : "Make it at least 8 characters. Zitadel may ask for more."}
        </p>
        {done || broken ? (
          <div className="mt-6 flex justify-end">
            <ButtonLink to={SIGN_IN_PATH} kind={done ? "main" : "plain"} icon="lock">
              Go to sign in
            </ButtonLink>
          </div>
        ) : (
          <form className="mt-6 flex flex-col gap-4" onSubmit={submit} noValidate>
            <TextField label="New password" type="password" autoComplete="new-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} error={problem && problem.field !== "again" ? problem.text : null} />
            <TextField label="The same again" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} error={problem?.field === "again" ? problem.text : null} />
            <div className="mt-1 flex justify-end">
              <Button type="submit" kind="main" icon="check" busy={reset.isPending && "Saving"} disabled={password.length < 8 || !again}>
                Save password
              </Button>
            </div>
          </form>
        )}
      </SignInCard>
    </SignInFrame>
  );
}
