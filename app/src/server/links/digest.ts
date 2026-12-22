import { createHash, randomBytes } from "node:crypto";

/** HTTP Digest auth (RFC 2617, MD5, qop=auth), which PrusaLink uses on current firmware. */

export type DigestChallenge = { realm: string; nonce: string; opaque?: string; qop?: string; algorithm?: string };

const md5 = (s: string) => createHash("md5").update(s).digest("hex");

/** Reads `WWW-Authenticate: Digest realm="x", nonce="y", …`; null when it is not a digest challenge. */
export function parseChallenge(header: string | null): DigestChallenge | null {
  if (!header || !/^\s*digest\s/i.test(header)) return null;
  const fields: Record<string, string> = {};
  for (const m of header.replace(/^\s*digest\s+/i, "").matchAll(/(\w+)=(?:"([^"]*)"|([^,\s]*))/g)) {
    fields[m[1]!.toLowerCase()] = m[2] ?? m[3] ?? "";
  }
  if (!fields.realm || !fields.nonce) return null;
  return { realm: fields.realm, nonce: fields.nonce, opaque: fields.opaque, qop: fields.qop, algorithm: fields.algorithm };
}

export function digestHeader(a: {
  username: string;
  password: string;
  method: string;
  uri: string;
  challenge: DigestChallenge;
  nc: number | string;
  cnonce?: string;
}) {
  const { challenge: c } = a;
  const nc = typeof a.nc === "number" ? a.nc.toString(16).padStart(8, "0") : a.nc;
  const cnonce = a.cnonce ?? randomBytes(8).toString("hex");
  const ha1 = md5(`${a.username}:${c.realm}:${a.password}`);
  const ha2 = md5(`${a.method}:${a.uri}`);
  // The server may offer "auth,auth-int"; we only do auth.
  const qop = c.qop ? "auth" : null;
  const response = qop ? md5(`${ha1}:${c.nonce}:${nc}:${cnonce}:${qop}:${ha2}`) : md5(`${ha1}:${c.nonce}:${ha2}`);
  const parts = [
    `username="${a.username}"`,
    `realm="${c.realm}"`,
    `nonce="${c.nonce}"`,
    `uri="${a.uri}"`,
    `response="${response}"`,
  ];
  if (qop) parts.push(`qop=${qop}`, `nc=${nc}`, `cnonce="${cnonce}"`);
  if (c.opaque) parts.push(`opaque="${c.opaque}"`);
  return `Digest ${parts.join(", ")}`;
}
