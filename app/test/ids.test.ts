import { describe, expect, it } from "vitest";

import { UUID_RE, isCode, isUniqueViolation, makeCode, normaliseCode, objectCode, partCode, parsePartCode, uuidv7, withCode } from "@server/ids";

describe("uuidv7", () => {
  it("is a version 7 UUID", () => {
    const id = uuidv7();
    expect(id).toMatch(UUID_RE);
    expect(id[14]).toBe("7");
    expect("89ab").toContain(id[19]);
  });
  it("sorts by when it was made", async () => {
    const a = uuidv7();
    await new Promise((r) => setTimeout(r, 3));
    const b = uuidv7();
    expect(a < b).toBe(true);
  });
});

describe("codes", () => {
  it.each([
    ["user", /^U-[0-9A-HJKMNP-TV-Z]{4}$/],
    ["printer", /^M-[0-9A-HJKMNP-TV-Z]{4}$/],
    ["job", /^J-[0-9A-HJKMNP-TV-Z]{5}$/],
    ["plate", /^P-[0-9A-HJKMNP-TV-Z]{5}$/],
  ] as const)("makes %s codes", (kind, shape) => {
    for (let i = 0; i < 200; i += 1) {
      const code = makeCode(kind);
      expect(code).toMatch(shape);
      expect(isCode(kind, code)).toBe(true);
    }
  });
  it("rarely repeats", () => {
    const seen = new Set(Array.from({ length: 5000 }, () => makeCode("job")));
    expect(seen.size).toBeGreaterThan(4990);
  });
  it("names parts and objects after their job and plate", () => {
    expect(partCode("J-7K3QX", 2)).toBe("J-7K3QX-2");
    expect(objectCode("P-4HD2Q", 7)).toBe("P-4HD2Q-07");
    expect(parsePartCode("j-7k3qx-2")).toEqual({ jobCode: "J-7K3QX", n: 2 });
    expect(parsePartCode("J-7K3QX")).toBeNull();
  });
  it("reads codes typed by hand", () => {
    expect(normaliseCode(" p-4hdoq ")).toBe("P-4HD0Q");
    expect(normaliseCode("j-a1lio")).toBe("J-A1110");
  });
  it("tries another code when one is taken", async () => {
    let tries = 0;
    const result = await withCode("job", async (code) => {
      tries += 1;
      if (tries < 3) throw Object.assign(new Error("dup"), { code: "23505", constraint_name: "jobs_code" });
      return code;
    });
    expect(tries).toBe(3);
    expect(isCode("job", result)).toBe(true);
  });
  it("does not retry other errors", async () => {
    await expect(withCode("job", async () => Promise.reject(new Error("boom")))).rejects.toThrow("boom");
    expect(isUniqueViolation({ cause: { code: "23505", constraint_name: "users_email" } }, "code")).toBe(false);
    expect(isUniqueViolation({ cause: { code: "23505", constraint_name: "users_code" } }, "code")).toBe(true);
  });
});
