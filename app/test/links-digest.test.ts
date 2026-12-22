import { describe, expect, it } from "vitest";

import { digestHeader, parseChallenge } from "../src/server/links/digest";

describe("digest auth", () => {
  it("matches the RFC 2617 example", () => {
    const header = digestHeader({
      username: "Mufasa",
      password: "Circle Of Life",
      method: "GET",
      uri: "/dir/index.html",
      challenge: { realm: "testrealm@host.com", nonce: "dcd98b7102dd2f0e8b11d0f600bfb0c093", qop: "auth", opaque: "5ccc069c403ebaf9f0171e9517f40e41" },
      nc: 1,
      cnonce: "0a4f113b",
    });
    expect(header).toContain('response="6629fae49393a05397450978507c4ef1"');
    expect(header).toContain("nc=00000001");
    expect(header).toContain("qop=auth");
  });

  it("reads a challenge and ignores other schemes", () => {
    const c = parseChallenge('Digest realm="Printer API", nonce="abc", qop="auth", algorithm=MD5');
    expect(c).toMatchObject({ realm: "Printer API", nonce: "abc", qop: "auth" });
    expect(parseChallenge("Basic realm=x")).toBeNull();
    expect(parseChallenge(null)).toBeNull();
  });
});
