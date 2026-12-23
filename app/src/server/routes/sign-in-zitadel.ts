import { Hono, type Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { z } from "zod";

import { ADMIN_ROLE, MEMBER_ROLE } from "@server/auth/config";
import { localUserFor } from "@server/auth/local-user";
import { ZitadelDown, ZitadelError, type Zitadel, type ZitadelSession } from "@server/auth/zitadel";
import { HttpError, body, hashToken, signIn, signOut, toMe } from "@server/http";
import { sessionToken } from "@server/ids";
import { isHttps } from "@server/security/proxy";
import type { CodeSignInInput, ForgotPasswordInput, Me, PasswordSignInInput, PasswordSignInResult, ResetPasswordInput, Role } from "@shared/api";

/*
 * Sign-in when Zitadel is set up. Our page, Zitadel's checks:
 *
 *   POST /session/password   email + password. Signed in, or { needs: "code" }
 *   POST /session/code       the authenticator app's code, after the password
 *   POST /session/forgot     email a reset link (always answers ok)
 *   POST /session/reset      a new password, with the code from that link
 *   DELETE /session          sign out
 *   GET /session/google      off to Google (through Zitadel), when set up
 *   GET /session/google/back where Zitadel sends them after; signs in and goes on
 *
 * Zitadel's own session only carries the checks; once they pass it is ended
 * and our usual session cookie is the sign-in.
 */

const WRONG = "That email and password do not match. Try again.";
/** How long the step between password and code may take, and how many codes may be tried. */
const STEP_MS = 5 * 60_000;
const STEP_TRIES = 5;
const STEP_COOKIE = "pp_signin_step";
/** Set when a Google sign-in starts here: coming back without it (a link from someone else) is refused. */
const GOOGLE_COOKIE = "pp_google";
const GOOGLE_MS = 10 * 60_000;
const googleStarts = new Map<string, { expires: number; next: string }>();
setInterval(() => {
  const now = Date.now();
  for (const [key, start] of googleStarts) if (start.expires <= now) googleStarts.delete(key);
}, 60_000).unref();

/** Only a path on this site, never somewhere else. */
const safeNext = (next: string | undefined) => (next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/");

const Password = z.object({
  email: z.string().trim().min(1, "Type your email.").max(320),
  password: z.string().min(1, "Type your password.").max(200),
}) satisfies z.ZodType<PasswordSignInInput, unknown>;
const Code = z.object({ code: z.string().trim().regex(/^\d{6,8}$/, "The code is six digits.") }) satisfies z.ZodType<CodeSignInInput, unknown>;
const Forgot = z.object({ email: z.string().trim().min(1, "Type your email.").max(320) }) satisfies z.ZodType<ForgotPasswordInput, unknown>;
const Reset = z.object({
  userId: z.string().trim().min(1).max(64),
  code: z.string().trim().min(1).max(64),
  password: z.string().min(8, "Make it at least 8 characters.").max(200),
}) satisfies z.ZodType<ResetPasswordInput, unknown>;

/** Waiting for a code: kept here (one instance), keyed by sha256 of the step cookie. */
type Step = { session: ZitadelSession; userId: string; role: Role; expires: number; tries: number };
const steps = new Map<string, Step>();
setInterval(() => {
  const now = Date.now();
  for (const [key, step] of steps) if (step.expires <= now) steps.delete(key);
}, 60_000).unref();

const has = (error: unknown, ...keys: string[]) => error instanceof ZitadelError && keys.some((k) => error.id.includes(k) || error.message.includes(k));

/** Turn Zitadel's trouble into words for the person at the screen; the details go to the log. */
function trouble(error: unknown, where: string): never {
  if (error instanceof HttpError) throw error;
  console.error(`[sign-in] ${where}:`, error instanceof Error ? error.message : error);
  if (error instanceof ZitadelDown) throw new HttpError(502, "The sign-in service is not answering. Try again in a minute.");
  throw new HttpError(502, "The sign-in service had a problem. Try again in a minute.");
}

/** Admin, member, or no way in: from their roles in our Zitadel project. */
function roleFrom(keys: string[]): Role | null {
  if (keys.includes(ADMIN_ROLE())) return "admin";
  if (keys.includes(MEMBER_ROLE())) return "member";
  return null;
}

export function zitadelSessionRoutes(zitadel: Zitadel, google: { idpId: string; appUrl: string } | null = null) {
  /** The checks passed: make sure Zitadel agrees, end its session, sign in here. */
  async function finish(c: Context, session: ZitadelSession, userId: string, role: Role, needTotp: boolean) {
    const factors = await zitadel.factors(session.sessionId);
    if (factors.userId !== userId || !factors.password || (needTotp && !factors.totp)) throw new HttpError(401, "Sign in again from the start.");
    const person = await zitadel.user(userId);
    await zitadel.endSession(session);
    const user = await localUserFor(person, role);
    await signOut(c);
    await signIn(c, user.id);
    return toMe(user);
  }

  return new Hono()
    .post("/password", async (c) => {
      const { email, password } = await body(c, Password);
      let step: Omit<Step, "expires" | "tries"> | null = null;
      try {
        const person = await zitadel.findByEmail(email);
        // Unknown and wrong say the same thing: the page must not tell who has an account.
        if (!person || !person.active) throw new HttpError(400, WRONG, { password: WRONG });
        let session: ZitadelSession;
        try {
          session = await zitadel.checkPassword(person.id, password);
        } catch (error) {
          if (has(error, "Errors.User.Locked", "COMMAND-JLK35", "COMMAND-SFA3t")) throw new HttpError(403, "This account is locked after too many wrong tries. Ask an admin to unlock it.");
          if (has(error, "Errors.User.Password.NotSet", "COMMAND-3nJ4t")) throw new HttpError(400, "This account has no password yet. Use “Forgot password?” to set one.");
          if (error instanceof ZitadelError && error.status < 500) throw new HttpError(400, WRONG, { password: WRONG });
          throw error;
        }
        const role = roleFrom(await zitadel.roles(person.id));
        if (!role) {
          await zitadel.endSession(session);
          throw new HttpError(403, "Your account has no access to Pretty Print yet. Ask an admin to add you.");
        }
        const methods = await zitadel.authMethods(person.id);
        if (methods.includes("AUTHENTICATION_METHOD_TYPE_TOTP")) {
          step = { session, userId: person.id, role };
        } else if (methods.some((m) => /U2F|OTP_SMS|OTP_EMAIL/.test(m))) {
          // A second factor this page cannot ask for: never let the password alone through.
          await zitadel.endSession(session);
          throw new HttpError(403, "Your account uses a second step this page cannot ask for yet (a security key, or a code by SMS or email). Turn on an authenticator app instead, or ask an admin.");
        } else {
          return c.json({ me: await finish(c, session, person.id, role, false) } satisfies PasswordSignInResult, 201);
        }
      } catch (error) {
        trouble(error, "password");
      }
      if (!step) throw new HttpError(401, "Sign in again from the start.");
      const token = sessionToken();
      steps.set(hashToken(token), { ...step, expires: Date.now() + STEP_MS, tries: 0 });
      setCookie(c, STEP_COOKIE, token, { httpOnly: true, sameSite: "Strict", path: "/api/session", maxAge: STEP_MS / 1000, secure: isHttps(c) });
      return c.json({ needs: "code" } satisfies PasswordSignInResult);
    })

    .post("/code", async (c) => {
      const { code } = await body(c, Code);
      const token = getCookie(c, STEP_COOKIE);
      const key = token ? hashToken(token) : "";
      const step = steps.get(key);
      if (!step || step.expires <= Date.now()) {
        steps.delete(key);
        throw new HttpError(409, "That took too long. Type your password again.");
      }
      try {
        try {
          step.session = await zitadel.checkTotp(step.session, code);
        } catch (error) {
          if (error instanceof ZitadelError && error.status < 500) {
            step.tries += 1;
            if (step.tries >= STEP_TRIES || has(error, "Errors.User.Locked")) {
              steps.delete(key);
              await zitadel.endSession(step.session);
              throw new HttpError(409, "Too many wrong codes. Type your password again.");
            }
            throw new HttpError(400, "That code is not right. Check the app and try again.", { code: "That code is not right." });
          }
          throw error;
        }
        steps.delete(key);
        deleteCookie(c, STEP_COOKIE, { path: "/api/session", secure: isHttps(c) });
        return c.json((await finish(c, step.session, step.userId, step.role, true)) satisfies Me, 201);
      } catch (error) {
        trouble(error, "code");
      }
    })

    .post("/forgot", async (c) => {
      const { email } = await body(c, Forgot);
      try {
        const person = await zitadel.findByEmail(email);
        if (person?.active) await zitadel.sendPasswordReset(person.id);
      } catch (error) {
        // Only an outage is worth saying; anything else would tell who has an account.
        if (error instanceof ZitadelDown) trouble(error, "forgot");
        console.error("[sign-in] forgot:", (error as Error).message);
      }
      return c.json({ ok: true as const });
    })

    .post("/reset", async (c) => {
      const { userId, code, password } = await body(c, Reset);
      try {
        await zitadel.resetPassword(userId, code, password);
      } catch (error) {
        if (error instanceof ZitadelError && error.status < 500) {
          if (/password|complexity/i.test(`${error.id} ${error.message}`) && !/code/i.test(error.id)) {
            throw new HttpError(400, "Zitadel wants a stronger password: longer, with upper and lower case, a number and a symbol.", { password: "Not strong enough." });
          }
          throw new HttpError(400, "That link has run out or was already used. Ask for a new one from the sign-in page.");
        }
        trouble(error, "reset");
      }
      return c.json({ ok: true as const });
    })

    /** Off to Google. Zitadel holds Google's settings; we only start it and say where to come back. */
    .get("/google", async (c) => {
      if (!google) throw new HttpError(404, "That is not here.");
      const back = `${google.appUrl}/api/session/google/back`;
      const failed = `${google.appUrl}/sign-in?google=failed`;
      let authUrl: string;
      try {
        authUrl = await zitadel.startIdpIntent(google.idpId, back, failed);
      } catch (error) {
        console.error("[sign-in] google start:", (error as Error).message);
        return c.redirect(`${google.appUrl}/sign-in?google=down`);
      }
      const token = sessionToken();
      googleStarts.set(hashToken(token), { expires: Date.now() + GOOGLE_MS, next: safeNext(c.req.query("next")) });
      // Lax, not Strict: the way back is a redirect from Google and Zitadel.
      setCookie(c, GOOGLE_COOKIE, token, { httpOnly: true, sameSite: "Lax", path: "/api/session/google", maxAge: GOOGLE_MS / 1000, secure: isHttps(c) });
      return c.redirect(authUrl);
    })

    /**
     * Back from Google. Zitadel adds the intent's id and token (and the user,
     * when their Google account is already linked). Someone new is linked to
     * the Zitadel user with the same, Google-verified email, or a user is made
     * for them; without a role in the project they are told to ask an admin.
     */
    .get("/google/back", async (c) => {
      if (!google) throw new HttpError(404, "That is not here.");
      const home = (reason: string) => c.redirect(`${google.appUrl}/sign-in?google=${reason}`);
      const token = getCookie(c, GOOGLE_COOKIE);
      const key = token ? hashToken(token) : "";
      const start = googleStarts.get(key);
      googleStarts.delete(key);
      deleteCookie(c, GOOGLE_COOKIE, { path: "/api/session/google", secure: isHttps(c) });
      if (!start || start.expires <= Date.now()) return home("again");
      const intentId = c.req.query("id") ?? "";
      const intentToken = c.req.query("token") ?? "";
      if (!intentId || !intentToken) return home("failed");
      try {
        const person = await zitadel.idpIntent(intentId, intentToken);
        let userId = person.userId ?? c.req.query("user") ?? null;
        if (!userId) {
          if (!person.email || !person.emailVerified) return home("unverified");
          const known = await zitadel.findByEmail(person.email);
          if (known) {
            await zitadel.addIdpLink(known.id, google.idpId, person);
            userId = known.id;
          } else {
            userId = await zitadel.createFromIdp(google.idpId, person);
            console.log(`[sign-in] google: made a Zitadel user for ${person.email}; it needs a role in the project`);
          }
        }
        const role = roleFrom(await zitadel.roles(userId));
        if (!role) return home("no-access");
        const session = await zitadel.checkIdpIntent(userId, intentId, intentToken);
        const factors = await zitadel.factors(session.sessionId);
        if (factors.userId !== userId || !factors.idp) {
          await zitadel.endSession(session);
          return home("failed");
        }
        const zUser = await zitadel.user(userId);
        await zitadel.endSession(session);
        if (!zUser.active) return home("no-access");
        const user = await localUserFor(zUser, role);
        await signOut(c);
        await signIn(c, user.id);
        return c.redirect(`${google.appUrl}${start.next}`);
      } catch (error) {
        console.error("[sign-in] google:", error instanceof Error ? `${error.message} ${(error as ZitadelError).id ?? ""}` : error);
        return home(error instanceof ZitadelDown ? "down" : "failed");
      }
    })

    .delete("/", async (c) => {
      await signOut(c);
      return c.json({ ok: true });
    });
}
