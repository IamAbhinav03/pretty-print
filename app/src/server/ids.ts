import crypto from "node:crypto";

/*
 * Identifiers.
 *
 * Every row has a UUIDv7 key: unique, and sortable by when it was made.
 * Things people talk about also get a short code they can read out loud:
 *
 *   users U-XXXX   printers M-XXXX   jobs J-XXXXX   plates P-XXXXX
 *   parts J-XXXXX-2 (job code and number)   plate objects P-XXXXX-07
 *
 * Codes use Crockford's base32 (no I, L, O or U), so they survive being
 * copied by hand. They are random; a clash is caught by the unique index and
 * the insert is tried again with a new code (see `withCode`).
 *
 * No database import here: tests and drizzle-kit load this file on its own.
 */

/** A version 7 UUID: 48 bits of milliseconds, then randomness. */
export function uuidv7(): string {
  const bytes = crypto.randomBytes(16);
  const now = BigInt(Date.now());
  for (let i = 0; i < 6; i += 1) bytes[i] = Number((now >> BigInt(8 * (5 - i))) & 0xffn);
  bytes[6] = (bytes[6]! & 0x0f) | 0x70;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export const CODE_KINDS = {
  user: { prefix: "U", length: 4 },
  printer: { prefix: "M", length: 4 },
  job: { prefix: "J", length: 5 },
  plate: { prefix: "P", length: 5 },
} as const;

export type CodeKind = keyof typeof CODE_KINDS;

function randomBase32(length: number): string {
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i += 1) out += CROCKFORD[bytes[i]! & 31];
  return out;
}

/** A fresh code, like "J-7K3QX". */
export function makeCode(kind: CodeKind): string {
  const { prefix, length } = CODE_KINDS[kind];
  return `${prefix}-${randomBase32(length)}`;
}

const codeRe = (kind: CodeKind) => new RegExp(`^${CODE_KINDS[kind].prefix}-[${CROCKFORD}]{${CODE_KINDS[kind].length}}$`);
const CODE_RES = Object.fromEntries(Object.keys(CODE_KINDS).map((k) => [k, codeRe(k as CodeKind)])) as Record<CodeKind, RegExp>;

export function isCode(kind: CodeKind, value: string): boolean {
  return CODE_RES[kind].test(value);
}

/** Codes typed by hand: lower case, and the letters Crockford reads as digits. */
export function normaliseCode(value: string): string {
  const upper = value.trim().toUpperCase();
  // Only the part after the prefix: "P-…" must stay a P.
  const dash = upper.indexOf("-");
  if (dash < 0) return upper;
  return upper.slice(0, dash + 1) + upper.slice(dash + 1).replace(/O/g, "0").replace(/[IL]/g, "1");
}

export const partCode = (jobCode: string, n: number) => `${jobCode}-${n}`;
export const objectCode = (plateCode: string, n: number) => `${plateCode}-${String(n).padStart(2, "0")}`;

/** "J-7K3QX-2" → { jobCode: "J-7K3QX", n: 2 }, or null. */
export function parsePartCode(value: string): { jobCode: string; n: number } | null {
  const match = /^(J-[0-9A-Z]{5})-(\d{1,3})$/.exec(normaliseCode(value));
  return match ? { jobCode: match[1]!, n: Number(match[2]) } : null;
}

/** Postgres' "duplicate key" error, possibly wrapped by drizzle. */
export function isUniqueViolation(error: unknown, constraintIncludes?: string): boolean {
  type PgError = { code?: string; constraint_name?: string; constraint?: string; cause?: unknown };
  let e = error as PgError | undefined;
  for (let depth = 0; e && depth < 4; depth += 1) {
    if (e.code === "23505") {
      const name = e.constraint_name ?? e.constraint ?? "";
      return !constraintIncludes || name.includes(constraintIncludes);
    }
    e = e.cause as PgError | undefined;
  }
  return false;
}

/** Run an insert with a fresh code, trying again if the code is already taken. */
export async function withCode<T>(kind: CodeKind, insert: (code: string) => Promise<T>, attempts = 8): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await insert(makeCode(kind));
    } catch (error) {
      if (attempt >= attempts || !isUniqueViolation(error, "code")) throw error;
    }
  }
}

/** A long random token, for session cookies. */
export const sessionToken = () => crypto.randomBytes(32).toString("base64url");
