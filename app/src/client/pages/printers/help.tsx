import type { ReactNode } from "react";

import { PixelIcon, type IconName } from "@client/ui/pixel/icons";
import type { PrinterView } from "@shared/api";

import { DEVELOPER_MODE } from "./words";

/** A box that says what is wrong, or what to do, in plain words. */
function Note({ tone, icon, title, children }: { tone: "info" | "warn" | "bad"; icon: IconName; title: string; children: ReactNode }) {
  const look = {
    info: "bg-link-wash/60 [--px-c:color-mix(in_srgb,var(--color-link)_18%,var(--color-link-wash))] text-link",
    warn: "bg-run-wash [--px-c:color-mix(in_srgb,var(--color-part)_50%,var(--color-run-wash))] text-run-deep",
    bad: "bg-back-wash [--px-c:color-mix(in_srgb,var(--color-back)_25%,var(--color-back-wash))] text-back-deep",
  }[tone];
  return (
    <div className={`px flex gap-3 p-3.5 ${look}`}>
      <PixelIcon name={icon} size={18} className="mt-px flex-none" />
      <div className="min-w-0 text-[0.88rem] leading-snug text-text">
        <div className="font-bold">{title}</div>
        <div className="mt-0.5 text-quiet">{children}</div>
      </div>
    </div>
  );
}

/** Why it cannot be watched or told to print, and what to do about it. */
export function Help({ printer }: { printer: PrinterView }) {
  const live = printer.live;
  if (!printer.configured) {
    return (
      <Note tone="info" icon="info" title="Not connected yet">
        Add its details to watch it live and send plates straight to it. Until then, download a plate's file and start it on the printer.
      </Note>
    );
  }
  if (!live || live.connection === "connecting") {
    return (
      <Note tone="info" icon="refresh" title="Connecting">
        Reaching the printer at <span className="font-mono">{printer.host}</span>. This takes a few seconds.
      </Note>
    );
  }
  if (live.connection === "offline") {
    return (
      <Note tone="warn" icon="warning" title="Not answering">
        Nothing came back from <span className="font-mono">{printer.host}</span>. Check it is switched on and on the same network{printer.link === "bambu" ? ", and that LAN Only Mode is still on" : ""}.
      </Note>
    );
  }
  if (live.connection === "error") {
    return (
      <Note tone="bad" icon="warning" title="Can't connect">
        {live.error ?? "The printer turned Pretty Print away."} {printer.link === "bambu" ? "If the access code was reset on the printer, type the new one." : "If its password or key was changed, type the new one."}
      </Note>
    );
  }
  if (live.commandsAllowed === false) {
    return (
      <Note tone="warn" icon="lock" title="Watch only">
        {DEVELOPER_MODE}
      </Note>
    );
  }
  if (live.gcodeState === "FAILED") {
    return (
      <Note tone="bad" icon="warning" title="The last print stopped">
        Clear the bed, then it is free for the next plate.
      </Note>
    );
  }
  return null;
}

