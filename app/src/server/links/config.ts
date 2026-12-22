/** The parts of a printer row that decide how the app reaches it. */
export type LinkRow = {
  link: string;
  host: string | null;
  serial: string | null;
  accessCode: string | null;
  apiKey: string | null;
  port: number | null;
  cameraUrl: string | null;
  model?: string | null;
};

export type LinkKind = "bambu" | "moonraker" | "prusalink" | "none";

export const linkKindOf = (p: Pick<LinkRow, "link">): LinkKind =>
  p.link === "bambu" || p.link === "moonraker" || p.link === "prusalink"
    ? p.link
    : "none";

/** Has what its link needs to be reached: Bambu wants all three, Klipper an address, Prusa an address and a password. */
export function linkConfigured(p: LinkRow): boolean {
  switch (linkKindOf(p)) {
    case "bambu":
      return Boolean(p.host && p.serial && p.accessCode);
    case "moonraker":
      return Boolean(p.host);
    case "prusalink":
      return Boolean(p.host && p.apiKey);
    default:
      return false;
  }
}

/** Everything the live link was built from: when this changes, the link is restarted. Null when there is nothing to connect to. */
export function linkConfigKey(p: LinkRow): string | null {
  if (!linkConfigured(p)) return null;
  const kind = linkKindOf(p);
  const parts =
    kind === "bambu"
      ? [p.host, p.serial, p.accessCode]
      : kind === "moonraker"
        ? [p.host, p.port, p.apiKey, p.model]
        : [p.host, p.port, p.apiKey, p.cameraUrl];
  return [kind, ...parts.map((x) => x ?? "")].join("|");
}
