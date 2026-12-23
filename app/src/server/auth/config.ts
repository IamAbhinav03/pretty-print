import fs from "node:fs";

/*
 * Which sign-in this install uses, from its settings alone.
 *
 *   No Zitadel settings at all   → "pick": the test accounts list, as before.
 *   Every Zitadel setting given  → "zitadel": email and password only; the
 *                                  account list and pick routes do not exist.
 *   Some given, some missing     → the app refuses to start. A typo must never
 *                                  fall back to the open account list.
 *
 * main.ts also asks Zitadel once at start (checkZitadel) and stops if the
 * token or project is wrong, for the same reason.
 */

export type ZitadelConfig = {
  /** Where the app reaches Zitadel, e.g. http://zitadel:8080. */
  url: string;
  /** A service user's personal access token. */
  token: string;
  /** The Zitadel project whose roles say who is an admin or a member. */
  projectId: string;
  /** This site's own address, for the link in password reset emails. Never taken from a request. */
  appUrl: string;
  /** Sent as the Host Zitadel should answer for, when `url` is not its public address. */
  instanceHost: string | null;
  /** The id of the Google identity provider in Zitadel, for "Sign in with Google". Null: no Google button. */
  googleIdpId: string | null;
  /** Email domains (like ashoka.edu.in) whose people get a Zitadel user made the first time they sign in with Google. Others must be in Zitadel already. */
  googleDomains: string[];
};

export class AuthConfigError extends Error {}

const REQUIRED = ["ZITADEL_URL", "ZITADEL_TOKEN", "ZITADEL_PROJECT_ID", "APP_URL"] as const;

const value = (env: NodeJS.ProcessEnv, name: string) => (env[name] ?? "").trim();

/** The token from ZITADEL_TOKEN, or from the file ZITADEL_TOKEN_FILE names (Zitadel writes one on first start). */
function token(env: NodeJS.ProcessEnv): string {
  const direct = value(env, "ZITADEL_TOKEN");
  if (direct) return direct;
  const file = value(env, "ZITADEL_TOKEN_FILE");
  if (!file) return "";
  try {
    return fs.readFileSync(file, "utf8").trim();
  } catch {
    throw new AuthConfigError(`ZITADEL_TOKEN_FILE is set to ${file}, but that file cannot be read.`);
  }
}

const cleanUrl = (name: string, raw: string) => {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new AuthConfigError(`${name} is not an address: "${raw}". Write it like http://zitadel:8080.`);
  }
  if (!/^https?:$/.test(parsed.protocol)) throw new AuthConfigError(`${name} must start with http:// or https://.`);
  return parsed.origin + parsed.pathname.replace(/\/+$/, "");
};

/** The Zitadel settings, null when none are given. Throws when they are half there. */
export function zitadelConfig(env: NodeJS.ProcessEnv = process.env): ZitadelConfig | null {
  const given = {
    ZITADEL_URL: value(env, "ZITADEL_URL"),
    ZITADEL_TOKEN: token(env),
    ZITADEL_PROJECT_ID: value(env, "ZITADEL_PROJECT_ID"),
    APP_URL: value(env, "APP_URL"),
  };
  // APP_URL alone is not a Zitadel setting; the others are.
  const zitadelSet = (["ZITADEL_URL", "ZITADEL_PROJECT_ID"] as const).some((k) => given[k]) || Boolean(value(env, "ZITADEL_TOKEN") || value(env, "ZITADEL_TOKEN_FILE"));
  if (!zitadelSet) return null;
  const missing = REQUIRED.filter((k) => !given[k]);
  if (missing.length) {
    throw new AuthConfigError(`Zitadel sign-in is half set up: ${missing.join(", ")} ${missing.length === 1 ? "is" : "are"} missing. Set all of ${REQUIRED.join(", ")}, or none of them for the test sign-in.`);
  }
  return {
    url: cleanUrl("ZITADEL_URL", given.ZITADEL_URL),
    token: given.ZITADEL_TOKEN,
    projectId: given.ZITADEL_PROJECT_ID,
    appUrl: cleanUrl("APP_URL", given.APP_URL),
    instanceHost: value(env, "ZITADEL_INSTANCE_HOST") || null,
    googleIdpId: value(env, "ZITADEL_GOOGLE_IDP_ID") || null,
    googleDomains: value(env, "ZITADEL_GOOGLE_DOMAINS")
      .split(",")
      .map((d) => d.trim().toLowerCase().replace(/^@/, ""))
      .filter(Boolean),
  };
}

/** The role key in the Zitadel project that makes someone an admin. Everyone else is a member. */
export const ADMIN_ROLE = () => value(process.env, "ZITADEL_ADMIN_ROLE") || "admin";
