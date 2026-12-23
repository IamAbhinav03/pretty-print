import crypto from "node:crypto";

import type { ZitadelConfig } from "./config";

/*
 * Sign-in through Zitadel's own login page: OpenID Connect, authorization
 * code with PKCE, done by our server (the browser never holds a token).
 *
 *   1. /api/auth/login sends the browser to Zitadel's authorize address, with
 *      a random state, nonce and PKCE challenge kept on our side.
 *   2. Zitadel shows its login page (Google, password, passkey, ...) and sends
 *      the browser back to /api/auth/callback with a code.
 *   3. We trade the code (and the PKCE verifier) for tokens at Zitadel's token
 *      address, straight over HTTPS, and ask its userinfo address who it is.
 *
 * The ID token comes straight from Zitadel's token address over TLS, so its
 * signature is not checked again here (OpenID Connect Core 3.1.3.7 allows
 * this); its issuer, audience, nonce and expiry are.
 */

export class OidcError extends Error {}
/** Zitadel could not be reached, or answered with something that is not JSON. */
export class OidcDown extends Error {}

type Discovery = { issuer: string; authorization_endpoint: string; token_endpoint: string; userinfo_endpoint: string; end_session_endpoint?: string };

export type OidcPerson = { id: string; email: string; name: string; roles: string[] };

export type Pending = { state: string; nonce: string; verifier: string };

const b64url = (buf: Buffer) => buf.toString("base64url");
export const randomToken = () => b64url(crypto.randomBytes(32));

type Fetch = typeof fetch;

export class Oidc {
  private discovery: Promise<Discovery> | null = null;

  constructor(
    readonly config: ZitadelConfig,
    private fetcher: Fetch = fetch,
  ) {}

  get redirectUri() {
    return `${this.config.appUrl}/api/auth/callback`;
  }

  private async json<T>(url: string, init?: RequestInit): Promise<T> {
    let res: Response;
    try {
      res = await this.fetcher(url, { ...init, signal: AbortSignal.timeout(15_000) });
    } catch (error) {
      throw new OidcDown(`Zitadel at ${this.config.url} did not answer: ${(error as Error).message}`);
    }
    const text = await res.text();
    let data: any;
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      throw new OidcDown(`Zitadel answered ${res.status} with something that is not JSON (${url}).`);
    }
    if (!res.ok) throw new OidcError(`${data.error ?? res.status}: ${data.error_description ?? data.message ?? "refused"}`);
    return data as T;
  }

  /** Zitadel's addresses, read once from its discovery document. A failed read is tried again next time. */
  addresses(): Promise<Discovery> {
    this.discovery ??= this.json<Discovery>(`${this.config.url}/.well-known/openid-configuration`).catch((error) => {
      this.discovery = null;
      throw error;
    });
    return this.discovery;
  }

  /** Where to send the browser, and what to keep until it comes back. */
  async start(): Promise<{ url: string; pending: Pending }> {
    const d = await this.addresses();
    const pending: Pending = { state: randomToken(), nonce: randomToken(), verifier: randomToken() };
    const challenge = b64url(crypto.createHash("sha256").update(pending.verifier).digest());
    const url = new URL(d.authorization_endpoint);
    url.search = new URLSearchParams({
      client_id: this.config.clientId,
      redirect_uri: this.redirectUri,
      response_type: "code",
      // The roles of our project come back with who they are.
      scope: `openid profile email urn:zitadel:iam:org:project:id:${this.config.projectId}:aud urn:zitadel:iam:org:projects:roles`,
      code_challenge: challenge,
      code_challenge_method: "S256",
      state: pending.state,
      nonce: pending.nonce,
    }).toString();
    return { url: url.toString(), pending };
  }

  /** Trade the code for tokens and read who signed in. Throws OidcError when Zitadel refuses or the answer does not add up. */
  async finish(code: string, pending: Pending): Promise<{ person: OidcPerson; idToken: string }> {
    const d = await this.addresses();
    const tokens = await this.json<{ access_token?: string; id_token?: string }>(d.token_endpoint, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
      body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: this.redirectUri, client_id: this.config.clientId, code_verifier: pending.verifier }).toString(),
    });
    if (!tokens.access_token || !tokens.id_token) throw new OidcError("Zitadel gave no tokens.");
    const claims = decodeJwt(tokens.id_token);
    if (claims.iss !== d.issuer) throw new OidcError("The ID token is from another issuer.");
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!aud.includes(this.config.clientId)) throw new OidcError("The ID token is for another application.");
    if (claims.nonce !== pending.nonce) throw new OidcError("The ID token's nonce does not match.");
    if (typeof claims.exp !== "number" || claims.exp * 1000 < Date.now() - 60_000) throw new OidcError("The ID token has run out.");

    const info = await this.json<Record<string, unknown>>(d.userinfo_endpoint, { headers: { authorization: `Bearer ${tokens.access_token}`, accept: "application/json" } });
    if (info.sub !== claims.sub) throw new OidcError("Userinfo is for someone else.");
    return { person: personFrom(info, this.config.projectId), idToken: tokens.id_token };
  }

  /** Zitadel's sign-out, coming back to our sign-in page. Null if Zitadel has none. */
  async signOutUrl(idToken: string | null): Promise<string | null> {
    const d = await this.addresses().catch(() => null);
    if (!d?.end_session_endpoint) return null;
    const url = new URL(d.end_session_endpoint);
    url.search = new URLSearchParams({
      client_id: this.config.clientId,
      post_logout_redirect_uri: `${this.config.appUrl}/sign-in`,
      ...(idToken ? { id_token_hint: idToken } : {}),
    }).toString();
    return url.toString();
  }
}

/** The payload of a JWT, unchecked: see the note at the top. */
export function decodeJwt(jwt: string): Record<string, any> {
  const part = jwt.split(".")[1];
  if (!part) throw new OidcError("The ID token is not a JWT.");
  try {
    return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
  } catch {
    throw new OidcError("The ID token could not be read.");
  }
}

/** Who they are, from userinfo. Zitadel puts roles under urn:zitadel:iam:org:project:<id>:roles (and :roles for the app's own project). */
export function personFrom(info: Record<string, unknown>, projectId: string): OidcPerson {
  const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const email = (text(info.email) || text(info.preferred_username)).toLowerCase();
  const name = text(info.name) || [text(info.given_name), text(info.family_name)].filter(Boolean).join(" ") || email.split("@")[0] || "Someone";
  const roles = new Set<string>();
  for (const key of [`urn:zitadel:iam:org:project:${projectId}:roles`, "urn:zitadel:iam:org:project:roles"]) {
    const v = info[key];
    if (v && typeof v === "object") for (const role of Object.keys(v)) roles.add(role);
  }
  return { id: text(info.sub), email, name, roles: [...roles] };
}
