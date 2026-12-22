import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { buildKeyring, isSealed, keyIdOf, open, seal, sealedWith } from "@server/security/keyring";
import { maskUrl } from "@server/security/mask";

const newKey = () => crypto.randomBytes(32).toString("base64");

describe("sealing secrets", () => {
  const ring = buildKeyring({ APP_ENCRYPTION_KEY: newKey() }, { production: true });

  it("writes enc:v1:<keyId>:<base64> and reads it back", () => {
    const sealed = seal("12345678", ring);
    expect(sealed).toMatch(/^enc:v1:[0-9a-f]{8}:[A-Za-z0-9+/=]+$/);
    expect(sealed).not.toContain("12345678");
    expect(sealedWith(sealed)).toBe(ring.current.id);
    expect(open(sealed, ring)).toBe("12345678");
  });

  it("uses a fresh IV each time", () => {
    expect(seal("same", ring)).not.toBe(seal("same", ring));
  });

  it("passes plain text through, so a value not yet migrated still reads", () => {
    expect(isSealed("12345678")).toBe(false);
    expect(open("12345678", ring)).toBe("12345678");
  });

  it("refuses a tampered value and a value from an unknown key", () => {
    const sealed = seal("secret", ring);
    const parts = sealed.split(":");
    const raw = Buffer.from(parts[3]!, "base64");
    raw[14] = raw[14]! ^ 1;
    expect(() => open([...parts.slice(0, 3), raw.toString("base64")].join(":"), ring)).toThrow();
    const other = buildKeyring({ APP_ENCRYPTION_KEY: newKey() }, { production: true });
    expect(() => open(sealed, other)).toThrow(/no key/);
  });

  it("keeps UTF-8 intact", () => {
    expect(open(seal("rtsp://user:pä55@cam/live", ring), ring)).toBe("rtsp://user:pä55@cam/live");
  });
});

describe("where the key comes from", () => {
  it("refuses to start in production without one, and says how to make one", () => {
    expect(() => buildKeyring({}, { production: true })).toThrow(/openssl rand -base64 32/);
  });

  it("rejects a key that is not 32 bytes", () => {
    expect(() => buildKeyring({ APP_ENCRYPTION_KEY: "c2hvcnQ=" }, { production: true })).toThrow(/32 bytes/);
  });

  it("reads APP_ENCRYPTION_KEY_FILE", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pp-key-"));
    const key = newKey();
    fs.writeFileSync(path.join(dir, "k"), key + "\n");
    const ring = buildKeyring({ APP_ENCRYPTION_KEY_FILE: path.join(dir, "k") }, { production: true });
    expect(ring.current.id).toBe(keyIdOf(Buffer.from(key, "base64")));
    expect(ring.source).toBe("file");
  });

  it("in development makes a key file outside the data folder, once, and warns", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pp-dev-"));
    const file = path.join(dir, "keys", "dev.key");
    const warnings: string[] = [];
    const first = buildKeyring({ NODE_ENV: "development" }, { devKeyFile: file, warn: (m) => warnings.push(m) });
    expect(warnings.join("")).toMatch(/DEVELOPMENT key/);
    expect(fs.statSync(file).mode & 0o077).toBe(0);
    const second = buildKeyring({ NODE_ENV: "development" }, { devKeyFile: file, warn: (m) => warnings.push(m) });
    expect(second.current.id).toBe(first.current.id);
    expect(warnings).toHaveLength(1);
  });

  it("will not put the development key inside DATA_DIR", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pp-data-"));
    expect(() => buildKeyring({ NODE_ENV: "development", DATA_DIR: dir }, { devKeyFile: path.join(dir, "k") })).toThrow(/DATA_DIR/);
  });
});

describe("rotating the key", () => {
  it("opens values written with an old key, and sealing again uses the new one", () => {
    const oldKey = newKey();
    const oldRing = buildKeyring({ APP_ENCRYPTION_KEY: oldKey }, { production: true });
    const sealedOld = seal("abcd1234", oldRing);

    const newRing = buildKeyring({ APP_ENCRYPTION_KEY: newKey(), APP_ENCRYPTION_KEYS_OLD: `${oldRing.current.id}:${oldKey}` }, { production: true });
    expect(sealedWith(sealedOld)).not.toBe(newRing.current.id);
    expect(open(sealedOld, newRing)).toBe("abcd1234");

    const again = seal(open(sealedOld, newRing), newRing);
    expect(sealedWith(again)).toBe(newRing.current.id);
    // Once every value is moved, the old key can go.
    const onlyNew = buildKeyring({ APP_ENCRYPTION_KEY: newRing.current.key.toString("base64") }, { production: true });
    expect(open(again, onlyNew)).toBe("abcd1234");
    expect(() => open(sealedOld, onlyNew)).toThrow();
  });

  it("takes an old key without an id, and works out the id", () => {
    const oldKey = newKey();
    const ring = buildKeyring({ APP_ENCRYPTION_KEY: newKey(), APP_ENCRYPTION_KEYS_OLD: oldKey }, { production: true });
    expect(ring.byId.has(keyIdOf(Buffer.from(oldKey, "base64")))).toBe(true);
  });
});

describe("masking an address", () => {
  it("hides the password of a login in the address", () => {
    expect(maskUrl("rtsp://admin:hunter2@192.168.1.5/live")).not.toContain("hunter2");
    expect(maskUrl("http://cam.local/stream?user=a&password=hunter2&action=stream")).not.toContain("hunter2");
    expect(maskUrl("http://cam.local/stream?action=stream")).toBe("http://cam.local/stream?action=stream");
    expect(maskUrl(null)).toBeNull();
  });

  it("is stable, so a page can send it back to mean 'keep what is saved'", () => {
    const url = "rtsp://admin:hunter2@192.168.1.5/live";
    expect(maskUrl(url)).toBe(maskUrl(url));
  });
});
