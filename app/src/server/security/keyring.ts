/*
 * The key that protects printer secrets in the database, and the rules for
 * where it may come from. Nothing here touches the database, and this file
 * imports nothing from the app (drizzle-kit loads the schema without aliases).
 *
 * The key is NOT stored in the database or the data volume. It comes from
 *   APP_ENCRYPTION_KEY        32 bytes, base64 (openssl rand -base64 32), or
 *   APP_ENCRYPTION_KEY_FILE   a file holding the same (for docker secrets).
 * Old keys, kept only to read values written before a rotation:
 *   APP_ENCRYPTION_KEYS_OLD   comma-separated "keyId:base64key" (or just base64key).
 * Without a key, development makes one in a file outside DATA_DIR; production refuses to start.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export type Keyring = {
  /** Used for everything written from now on. */
  current: { id: string; key: Buffer };
  /** Every key a stored value may have been written with, the current one included. */
  byId: Map<string, Buffer>;
  /** Where the key came from, for the log. Never the key itself. */
  source: "env" | "file" | "dev-file";
};

export const KEY_HELP =
  "Make one with `openssl rand -base64 32`, put it in the host's .env as APP_ENCRYPTION_KEY=<that value> (or point APP_ENCRYPTION_KEY_FILE at a file holding it), keep a copy somewhere safe apart from the database backups, then start again.";

type Env = Record<string, string | undefined>;
export type KeyringOptions = {
  production?: boolean;
  /** Where development keeps its generated key. */
  devKeyFile?: string;
  warn?: (message: string) => void;
};

/** A short name for a key, safe to store beside the values it protects. */
export const keyIdOf = (key: Buffer) => crypto.createHash("sha256").update(key).digest("hex").slice(0, 8);

export function parseKey(text: string, label: string): Buffer {
  const key = Buffer.from(text.trim(), "base64");
  if (key.length !== 32) throw new Error(`${label} must be 32 bytes, base64 encoded. ${KEY_HELP}`);
  return key;
}

function parseOld(list: string): Array<{ id: string; key: Buffer }> {
  return list
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((entry) => {
      const colon = entry.indexOf(":");
      const key = parseKey(colon < 0 ? entry : entry.slice(colon + 1), "APP_ENCRYPTION_KEYS_OLD");
      return { id: colon < 0 ? keyIdOf(key) : entry.slice(0, colon), key };
    });
}

export function buildKeyring(env: Env, options: KeyringOptions = {}): Keyring {
  const production = options.production ?? env.NODE_ENV === "production";
  let text = env.APP_ENCRYPTION_KEY?.trim();
  let source: Keyring["source"] = "env";
  if (!text && env.APP_ENCRYPTION_KEY_FILE) {
    try {
      text = fs.readFileSync(env.APP_ENCRYPTION_KEY_FILE, "utf8").trim();
    } catch {
      throw new Error(`APP_ENCRYPTION_KEY_FILE (${env.APP_ENCRYPTION_KEY_FILE}) could not be read.`);
    }
    source = "file";
  }
  if (!text) {
    if (production) throw new Error(`No encryption key is set, so Pretty Print will not start: it would have nowhere safe to keep printer secrets. ${KEY_HELP}`);
    const file = path.resolve(options.devKeyFile ?? env.APP_DEV_KEY_FILE ?? path.join(os.homedir(), ".pretty-print", "dev-encryption.key"));
    const data = env.DATA_DIR ? path.resolve(env.DATA_DIR) : null;
    if (data && (file === data || file.startsWith(data + path.sep))) throw new Error("The development key file must not be inside DATA_DIR: the key has to live apart from the data.");
    if (fs.existsSync(file)) text = fs.readFileSync(file, "utf8").trim();
    else {
      fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
      text = crypto.randomBytes(32).toString("base64");
      fs.writeFileSync(file, text + "\n", { mode: 0o600 });
      (options.warn ?? console.warn)(`[secrets] No APP_ENCRYPTION_KEY: made a DEVELOPMENT key at ${file}. Never use it for a real deployment; set APP_ENCRYPTION_KEY there.`);
    }
    source = "dev-file";
  }
  const key = parseKey(text, "The encryption key");
  const current = { id: keyIdOf(key), key };
  const byId = new Map<string, Buffer>([[current.id, key]]);
  for (const old of parseOld(env.APP_ENCRYPTION_KEYS_OLD ?? "")) if (!byId.has(old.id)) byId.set(old.id, old.key);
  return { current, byId, source };
}

/* ---------- sealing and opening ---------- */

const PREFIX = "enc:v1:";
export const isSealed = (value: string) => value.startsWith(PREFIX);

/** `enc:v1:<keyId>:<base64 iv|ciphertext|tag>`, AES-256-GCM with a fresh random 12-byte IV. */
export function seal(plain: string, ring: Keyring): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", ring.current.key, iv);
  cipher.setAAD(Buffer.from(ring.current.id));
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return `${PREFIX}${ring.current.id}:${Buffer.concat([iv, body, cipher.getAuthTag()]).toString("base64")}`;
}

/** The key id a sealed value was written with, or null for plain text. */
export const sealedWith = (value: string) => (isSealed(value) ? (value.slice(PREFIX.length).split(":")[0] ?? null) : null);

/** Plain text comes back as it is (not migrated yet). Throws when the key is missing or the value was tampered with. */
export function open(value: string, ring: Keyring): string {
  if (!isSealed(value)) return value;
  const rest = value.slice(PREFIX.length);
  const colon = rest.indexOf(":");
  const id = rest.slice(0, colon);
  const key = ring.byId.get(id);
  if (colon < 0 || !key) throw new Error(`no key "${id}" to read this with`);
  const raw = Buffer.from(rest.slice(colon + 1), "base64");
  if (raw.length < 12 + 16) throw new Error("the value is cut short");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
  decipher.setAAD(Buffer.from(id));
  decipher.setAuthTag(raw.subarray(raw.length - 16));
  return Buffer.concat([decipher.update(raw.subarray(12, raw.length - 16)), decipher.final()]).toString("utf8");
}

/* ---------- the process's keyring ---------- */

let ring: Keyring | null = null;

/** Loads the key once. main.ts calls it first, so a missing key stops the start. */
export function keyring(): Keyring {
  return (ring ??= buildKeyring(process.env));
}

export function useKeyring(next: Keyring | null) {
  ring = next;
}
