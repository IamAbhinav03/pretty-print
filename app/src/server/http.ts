import fs from "node:fs";
import { Readable } from "node:stream";

import { asc, eq } from "drizzle-orm";
import type { Context, MiddlewareHandler } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import type { ZodType } from "zod";

import { db } from "@server/db";
import { users, type User } from "@server/db/schema";
import type { Role } from "@shared/api";

/** An error whose message is fit to show to the person who caused it. */
export class HttpError extends Error {
  constructor(
    public status: 400 | 403 | 404 | 409 | 413 | 415 | 422 | 502,
    message: string,
    public fields?: Record<string, string>,
    public detail?: string,
  ) {
    super(message);
  }
}

export const notFound = () => new HttpError(404, "That is not here.");

/*
 * Test-mode roles. There is no login yet: whoever is at the screen flips the
 * switch in the top bar, and a cookie remembers it.
 */
const ROLE_COOKIE = "pp_role";

export function roleOf(c: Context): Role {
  return getCookie(c, ROLE_COOKIE) === "admin" ? "admin" : "user";
}

export function setRole(c: Context, role: Role) {
  setCookie(c, ROLE_COOKIE, role, { httpOnly: true, sameSite: "Lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
}

export async function userFor(role: Role): Promise<User> {
  const [user] = await db.select().from(users).where(eq(users.role, role)).orderBy(asc(users.id)).limit(1);
  if (!user) throw new Error(`No seeded ${role} user. Has the database been migrated?`);
  return user;
}

export const viewer = (c: Context) => userFor(roleOf(c));

/** Everything behind this answers 404 to members: it does not confirm what exists. */
export const adminOnly: MiddlewareHandler = async (c, next) => {
  if (roleOf(c) !== "admin") throw notFound();
  await next();
};

/** Read and check a JSON body, turning the first problem per field into words. */
export async function body<T>(c: Context, schema: ZodType<T>): Promise<T> {
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (parsed.success) return parsed.data;
  const fields: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const key = String(issue.path[0] ?? "");
    if (key && !fields[key]) fields[key] = issue.message;
  }
  throw new HttpError(400, parsed.error.issues[0]?.message ?? "That did not look right.", fields);
}

export function idParam(c: Context, name = "id"): number {
  const id = Number(c.req.param(name));
  if (!Number.isInteger(id) || id <= 0) throw notFound();
  return id;
}

/** Stream a file from disk. */
export function sendFile(full: string, headers: Record<string, string>) {
  if (!fs.existsSync(full)) throw notFound();
  return new Response(Readable.toWeb(fs.createReadStream(full)) as ReadableStream, {
    headers: { "content-length": String(fs.statSync(full).size), ...headers },
  });
}
