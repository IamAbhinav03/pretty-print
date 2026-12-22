import fs from "node:fs";
import { Readable } from "node:stream";

import { and, eq, gt } from "drizzle-orm";
import type { Context, MiddlewareHandler } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { ZodType } from "zod";

import { db } from "@server/db";
import { sessions, users, type User } from "@server/db/schema";
import { UUID_RE, sessionToken } from "@server/ids";
import type { Me } from "@shared/api";

/** An error whose message is fit to show to the person who caused it. */
export class HttpError extends Error {
  constructor(
    public status: 400 | 401 | 403 | 404 | 409 | 413 | 415 | 422 | 502,
    message: string,
    public fields?: Record<string, string>,
    public detail?: string,
  ) {
    super(message);
  }
}

export const notFound = () => new HttpError(404, "That is not here.");

/*
 * Signing in. For now there are no passwords: the sign-in screen lists the
 * accounts and whoever is at the screen picks one. The browser keeps a
 * random session id in an httpOnly cookie; the sessions table says whose.
 */
const SESSION_COOKIE = "pp_session";
const SESSION_DAYS = 30;

export async function signIn(c: Context, userId: string) {
  const id = sessionToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.insert(sessions).values({ id, userId, expiresAt });
  setCookie(c, SESSION_COOKIE, id, { httpOnly: true, sameSite: "Lax", path: "/", maxAge: SESSION_DAYS * 86_400 });
}

export async function signOut(c: Context) {
  const id = getCookie(c, SESSION_COOKIE);
  if (id) await db.delete(sessions).where(eq(sessions.id, id));
  deleteCookie(c, SESSION_COOKIE, { path: "/" });
}

/** The signed-in person, or null. Remembered for the rest of the request. */
export async function currentUser(c: Context): Promise<User | null> {
  const known = c.get("user" as never) as User | null | undefined;
  if (known !== undefined) return known;
  const id = getCookie(c, SESSION_COOKIE);
  let user: User | null = null;
  if (id) {
    const [row] = await db
      .select({ user: users })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(and(eq(sessions.id, id), gt(sessions.expiresAt, new Date())))
      .limit(1);
    user = row?.user ?? null;
  }
  c.set("user" as never, user as never);
  return user;
}

/** The signed-in person. Answers 401 (and tells the page to go to sign-in) when there is none. */
export async function viewer(c: Context): Promise<User> {
  const user = await currentUser(c);
  if (!user) throw new HttpError(401, "Sign in first.");
  return user;
}

export const toMe = (user: User): Me => ({ id: user.id, code: user.code, name: user.name, email: user.email, role: user.role, buddyOn: user.buddyOn });

/** Everything behind this needs someone signed in. */
export const signedIn: MiddlewareHandler = async (c, next) => {
  await viewer(c);
  await next();
};

/** Everything behind this answers 404 to members: it does not confirm what exists. */
export const adminOnly: MiddlewareHandler = async (c, next) => {
  const user = await viewer(c);
  if (user.role !== "admin") throw notFound();
  await next();
};

/** Read and check a JSON body, turning the first problem per field into words. */
export async function body<T>(c: Context, schema: ZodType<T>): Promise<T> {
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (parsed.success) return parsed.data;
  const fields: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path.map(String).join(".");
    if (key && !fields[key]) fields[key] = issue.message;
  }
  throw new HttpError(400, parsed.error.issues[0]?.message ?? "That did not look right.", fields);
}

/** A UUID from the path, or 404. */
export function uuidParam(c: Context, name = "id"): string {
  const id = c.req.param(name) ?? "";
  if (!UUID_RE.test(id)) throw notFound();
  return id.toLowerCase();
}

/** Stream a file from disk. */
export function sendFile(full: string, headers: Record<string, string>) {
  if (!fs.existsSync(full)) throw notFound();
  return new Response(Readable.toWeb(fs.createReadStream(full)) as ReadableStream, {
    headers: { "content-length": String(fs.statSync(full).size), ...headers },
  });
}
