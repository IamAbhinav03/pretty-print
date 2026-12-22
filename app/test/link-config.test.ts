import { describe, expect, it } from "vitest";

import { linkConfigKey, linkConfigured, linkKindOf, type LinkRow } from "@server/links/config";
import { makeLink } from "@server/links/make";

const row = (over: Partial<LinkRow>): LinkRow => ({ link: "none", host: null, serial: null, accessCode: null, apiKey: null, port: null, cameraUrl: null, ...over });

describe("which link a printer has", () => {
  it("treats anything unknown as no link", () => {
    expect(linkKindOf({ link: "octoprint" })).toBe("none");
    expect(linkKindOf({ link: "moonraker" })).toBe("moonraker");
  });

  it("asks each link for what it needs", () => {
    expect(linkConfigured(row({ link: "bambu", host: "h", serial: "s" }))).toBe(false);
    expect(linkConfigured(row({ link: "bambu", host: "h", serial: "s", accessCode: "a" }))).toBe(true);
    expect(linkConfigured(row({ link: "moonraker", host: "h" }))).toBe(true);
    expect(linkConfigured(row({ link: "moonraker" }))).toBe(false);
    expect(linkConfigured(row({ link: "prusalink", host: "h" }))).toBe(false);
    expect(linkConfigured(row({ link: "prusalink", host: "h", apiKey: "k" }))).toBe(true);
    expect(linkConfigured(row({ link: "none", host: "h" }))).toBe(false);
  });
});

describe("the key a link is restarted on", () => {
  it("is null when there is nothing to connect to", () => {
    expect(linkConfigKey(row({ link: "prusalink", host: "h" }))).toBeNull();
  });

  it("changes with every field the link uses", () => {
    const base = row({ link: "moonraker", host: "h", port: 7125, apiKey: "k" });
    const key = linkConfigKey(base);
    expect(linkConfigKey({ ...base })).toBe(key);
    expect(linkConfigKey({ ...base, host: "h2" })).not.toBe(key);
    expect(linkConfigKey({ ...base, port: 80 })).not.toBe(key);
    expect(linkConfigKey({ ...base, apiKey: "k2" })).not.toBe(key);
    const prusa = row({ link: "prusalink", host: "h", apiKey: "k" });
    expect(linkConfigKey({ ...prusa, cameraUrl: "rtsp://x" })).not.toBe(linkConfigKey(prusa));
    const bambu = row({ link: "bambu", host: "h", serial: "s", accessCode: "a" });
    expect(linkConfigKey({ ...bambu, accessCode: "b" })).not.toBe(linkConfigKey(bambu));
  });
});

describe("picking the link class", () => {
  it("builds the class for the printer's link", () => {
    expect(makeLink(row({ link: "bambu", host: "h", serial: "s", accessCode: "a" }))?.kind).toBe("bambu");
    expect(makeLink(row({ link: "moonraker", host: "h" }))?.kind).toBe("moonraker");
    expect(makeLink(row({ link: "prusalink", host: "h", apiKey: "k" }))?.kind).toBe("prusalink");
    expect(makeLink(row({ link: "none", host: "h" }))).toBeNull();
    expect(makeLink(row({ link: "prusalink", host: "h" }))).toBeNull();
  });
});
