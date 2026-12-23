import type { ZitadelConfig } from "./config";

/*
 * The few Zitadel calls the sign-in needs, made with a service user's
 * personal access token. The browser never talks to Zitadel and never sees
 * the token: it talks to our routes, which talk to Zitadel.
 *
 *   Session API v2   check a password, then a TOTP code
 *   User API v2      find someone by email, their second factors, password reset
 *   Management v1    their roles in our project, and the start-up check
 *   IdP intents v2   "Sign in with Google": Google's page, then back here
 */

export class ZitadelError extends Error {
  constructor(
    public status: number,
    message: string,
    /** Zitadel's own error id, like "COMMAND-3M0fs" or "Errors.User.Password.Invalid". */
    public id = "",
  ) {
    super(message);
  }
}

/** Zitadel could not be reached at all, or answered with something that is not JSON. */
export class ZitadelDown extends Error {}

export type ZitadelUser = { id: string; email: string; name: string; active: boolean };
export type ZitadelSession = { sessionId: string; sessionToken: string };

/** What Google said about someone, read back through Zitadel. `userId` is set when they are already linked to a Zitadel user. */
export type IdpPerson = {
  userId: string | null;
  idpUserId: string;
  idpUserName: string;
  email: string;
  emailVerified: boolean;
  givenName: string;
  familyName: string;
};

type Fetch = typeof fetch;

export class Zitadel {
  constructor(
    private config: ZitadelConfig,
    private fetcher: Fetch = fetch,
  ) {}

  private async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = { authorization: `Bearer ${this.config.token}`, accept: "application/json" };
    if (body !== undefined) headers["content-type"] = "application/json";
    // When the app reaches Zitadel by an inside name (http://zitadel:8080), tell it which instance is meant.
    if (this.config.instanceHost) {
      headers["x-zitadel-instance-host"] = this.config.instanceHost;
      headers["x-zitadel-public-host"] = this.config.instanceHost;
    }
    let res: Response;
    try {
      // Zitadel holds a wrong password back for up to ~10 s; wait longer than that.
      res = await this.fetcher(`${this.config.url}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(20_000) });
    } catch (error) {
      throw new ZitadelDown(`Zitadel at ${this.config.url} did not answer: ${(error as Error).message}`);
    }
    const text = await res.text();
    let data: unknown = null;
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      throw new ZitadelDown(`Zitadel at ${this.config.url} answered ${res.status} with something that is not JSON.`);
    }
    if (!res.ok) {
      const e = (data ?? {}) as { message?: string; details?: { id?: string; message?: string }[] };
      const detail = e.details?.find((d) => d.id);
      // The id ("COMMAND-3M0fs") and the message key ("Errors.User.Password.Invalid") both go in, to match on either.
      throw new ZitadelError(res.status, e.message ?? `Zitadel answered ${res.status}`, [detail?.id, detail?.message].filter(Boolean).join(" "));
    }
    return data as T;
  }

  /** At start: the token works and the project is there. Throws with words for the log. */
  async checkSetup(): Promise<void> {
    try {
      await this.call("GET", `/management/v1/projects/${encodeURIComponent(this.config.projectId)}`);
    } catch (error) {
      if (error instanceof ZitadelError && (error.status === 401 || error.status === 403)) throw new Error(`Zitadel refused ZITADEL_TOKEN (${error.status}: ${error.message}). Check the service user's token and its roles.`);
      if (error instanceof ZitadelError && error.status === 404) throw new Error(`Zitadel has no project ${this.config.projectId} that this token can see. Check ZITADEL_PROJECT_ID.`);
      throw error;
    }
  }

  /** The person whose email (or login name) this is, or null. */
  async findByEmail(email: string): Promise<ZitadelUser | null> {
    const method = "TEXT_QUERY_METHOD_EQUALS_IGNORE_CASE";
    const found = await this.call<{ result?: RawUser[] }>("POST", "/v2/users", {
      query: { limit: 2 },
      queries: [{ orQuery: { queries: [{ emailQuery: { emailAddress: email, method } }, { loginNameQuery: { loginName: email, method } }] } }],
    });
    const people = (found.result ?? []).filter((u) => u.human);
    // Two people answering to one email: refuse rather than guess.
    return people.length === 1 ? toUser(people[0]!) : null;
  }

  async user(userId: string): Promise<ZitadelUser> {
    const { user } = await this.call<{ user: RawUser }>("GET", `/v2/users/${encodeURIComponent(userId)}`);
    return toUser(user);
  }

  /** A new session with the password checked. Fails (ZitadelError) when the password is wrong. */
  async checkPassword(userId: string, password: string): Promise<ZitadelSession> {
    const s = await this.call<{ sessionId: string; sessionToken: string }>("POST", "/v2/sessions", { checks: { user: { userId }, password: { password } } });
    return { sessionId: s.sessionId, sessionToken: s.sessionToken };
  }

  /** Add the TOTP code to the session. Fails when the code is wrong. */
  async checkTotp(session: ZitadelSession, code: string): Promise<ZitadelSession> {
    const s = await this.call<{ sessionToken?: string }>("PATCH", `/v2/sessions/${encodeURIComponent(session.sessionId)}`, { checks: { totp: { code } } });
    return { sessionId: session.sessionId, sessionToken: s.sessionToken ?? session.sessionToken };
  }

  /** Which checks the session has passed, and for whom. Read back from Zitadel, not trusted from our side. */
  async factors(sessionId: string): Promise<{ userId: string; password: boolean; totp: boolean; idp: boolean }> {
    const { session } = await this.call<{
      session: { factors?: { user?: { id?: string }; password?: { verifiedAt?: string }; totp?: { verifiedAt?: string }; intent?: { verifiedAt?: string } } };
    }>(
      "GET",
      `/v2/sessions/${encodeURIComponent(sessionId)}`,
    );
    const f = session.factors ?? {};
    return { userId: f.user?.id ?? "", password: Boolean(f.password?.verifiedAt), totp: Boolean(f.totp?.verifiedAt), idp: Boolean(f.intent?.verifiedAt) };
  }

  /** Start a sign-in at an identity provider (Google). Answers the address to send the browser to. */
  async startIdpIntent(idpId: string, successUrl: string, failureUrl: string): Promise<string> {
    const r = await this.call<{ authUrl?: string }>("POST", "/v2/idp_intents", { idpId, urls: { successUrl, failureUrl } });
    if (!r.authUrl) throw new ZitadelDown("Zitadel did not give an address to sign in at. Is the identity provider an OAuth or OIDC one?");
    return r.authUrl;
  }

  /** What the provider said, once the person is back. Fails when the intent is unknown, used, or its token is wrong. */
  async idpIntent(intentId: string, intentToken: string): Promise<IdpPerson> {
    const r = await this.call<{ userId?: string; idpInformation?: { userId?: string; userName?: string; rawInformation?: Record<string, unknown> } }>(
      "POST",
      `/v2/idp_intents/${encodeURIComponent(intentId)}`,
      { idpIntentToken: intentToken },
    );
    const info = r.idpInformation ?? {};
    // Google's userinfo, as Zitadel passes it on: at the top, or under "User" in some versions.
    const raw = (info.rawInformation ?? {}) as Record<string, unknown>;
    const u = (typeof raw.User === "object" && raw.User ? raw.User : raw) as Record<string, unknown>;
    const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
    const email = (text(u.email) || text(info.userName)).toLowerCase();
    return {
      userId: r.userId || null,
      idpUserId: text(info.userId),
      idpUserName: text(info.userName) || email,
      email,
      emailVerified: u.email_verified === true || u.email_verified === "true",
      givenName: text(u.given_name) || text(u.name).split(" ")[0] || email.split("@")[0] || "New",
      familyName: text(u.family_name) || text(u.name).split(" ").slice(1).join(" ") || "Member",
    };
  }

  /** Link a Zitadel user to their Google account, so the next sign-in finds them by it. */
  async addIdpLink(userId: string, idpId: string, person: IdpPerson): Promise<void> {
    await this.call("POST", `/v2/users/${encodeURIComponent(userId)}/links`, { idpLink: { idpId, userId: person.idpUserId, userName: person.idpUserName } });
  }

  /** A new Zitadel user for someone who came with Google, linked to it, with the email Google vouched for. */
  async createFromIdp(idpId: string, person: IdpPerson): Promise<string> {
    const r = await this.call<{ userId: string }>("POST", "/v2/users/human", {
      username: person.email,
      profile: { givenName: person.givenName, familyName: person.familyName },
      email: { email: person.email, isVerified: true },
      idpLinks: [{ idpId, userId: person.idpUserId, userName: person.idpUserName }],
    });
    return r.userId;
  }

  /** A new session with the provider's word as the check. Fails when the intent is not for this user. */
  async checkIdpIntent(userId: string, intentId: string, intentToken: string): Promise<ZitadelSession> {
    const s = await this.call<{ sessionId: string; sessionToken: string }>("POST", "/v2/sessions", {
      checks: { user: { userId }, idpIntent: { idpIntentId: intentId, idpIntentToken: intentToken } },
    });
    return { sessionId: s.sessionId, sessionToken: s.sessionToken };
  }

  /** Our cookie is the sign-in; Zitadel's session was only for the checks. */
  async endSession(session: ZitadelSession): Promise<void> {
    await this.call("DELETE", `/v2/sessions/${encodeURIComponent(session.sessionId)}`, {}).catch(() => {});
  }

  /** The second factors someone has set up, like "AUTHENTICATION_METHOD_TYPE_TOTP". */
  async authMethods(userId: string): Promise<string[]> {
    const r = await this.call<{ authMethodTypes?: string[] }>("GET", `/v2/users/${encodeURIComponent(userId)}/authentication_methods`);
    return r.authMethodTypes ?? [];
  }

  /** Their role keys in our project. */
  async roles(userId: string): Promise<string[]> {
    const r = await this.call<{ result?: { roleKeys?: string[] }[] }>("POST", "/management/v1/users/grants/_search", {
      query: { limit: 50 },
      queries: [{ userIdQuery: { userId } }, { projectIdQuery: { projectId: this.config.projectId } }],
    });
    return [...new Set((r.result ?? []).flatMap((g) => g.roleKeys ?? []))];
  }

  /** Email them a link to our own reset page. */
  async sendPasswordReset(userId: string): Promise<void> {
    const urlTemplate = `${this.config.appUrl}/reset-password?user={{.UserID}}&code={{.Code}}`;
    await this.call("POST", `/v2/users/${encodeURIComponent(userId)}/password_reset`, { sendLink: { notificationType: "NOTIFICATION_TYPE_Email", urlTemplate } });
  }

  async resetPassword(userId: string, code: string, password: string): Promise<void> {
    await this.call("POST", `/v2/users/${encodeURIComponent(userId)}/password`, { newPassword: { password, changeRequired: false }, verificationCode: code });
  }
}

type RawUser = {
  userId?: string;
  id?: string;
  state?: string;
  username?: string;
  preferredLoginName?: string;
  human?: { profile?: { givenName?: string; familyName?: string; displayName?: string }; email?: { email?: string } };
};

function toUser(u: RawUser): ZitadelUser {
  const p = u.human?.profile ?? {};
  const email = (u.human?.email?.email ?? u.preferredLoginName ?? u.username ?? "").toLowerCase();
  const name = p.displayName?.trim() || [p.givenName, p.familyName].filter(Boolean).join(" ").trim() || email.split("@")[0] || "Someone";
  return { id: u.userId ?? u.id ?? "", email, name, active: !u.state || u.state === "USER_STATE_ACTIVE" };
}
