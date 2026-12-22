import type { MenuEntry } from "@client/ui/context-menu-logic";
import type { IconName } from "@client/ui/pixel/icons";
import type { PlateView } from "@shared/api";

import type { Offers } from "../plate/actions";
import type { PrintAction } from "./print-action";

/*
 * The right-click menus for plates: a card on the Plates page, the plate's
 * own page, and the prints and parts listed on it. They only offer what the
 * buttons there already do.
 */

/** The card's print button, as the menu words it. */
export const PRINT_WORDS: Record<PrintAction, { label: string; icon: IconName }> = {
  send: { label: "Print", icon: "send" },
  "slice-send": { label: "Slice and print", icon: "layers" },
  retry: { label: "Try again", icon: "refresh" },
  again: { label: "Print again", icon: "refresh" },
};

export type PrintChoice = {
  label: string;
  icon: IconName;
  run: () => void;
  /** Why it cannot be used now (the printer is not set up or not answering). */ blocked: string | null;
};

const editLink = (code: string): MenuEntry => ({
  kind: "link",
  label: "Edit plate",
  icon: "pencil",
  to: `/plates/${code}/edit`,
});
const copyCode = (code: string): MenuEntry => ({
  kind: "copy",
  label: `Copy ${code}`,
  icon: "copy",
  text: code,
});

/** A plate card: open it (here or in a new tab), its print button, edit it, copy its code. */
export function plateCardMenu(plate: Pick<PlateView, "code" | "editable">, print: PrintChoice | null): MenuEntry[] {
  return [
    { kind: "link", label: "Open", icon: "eye", to: `/plates/${plate.code}` },
    {
      kind: "link",
      label: "Open in a new tab",
      icon: "external",
      to: `/plates/${plate.code}`,
      newTab: true,
    },
    { kind: "separator" },
    print && {
      label: print.label,
      icon: print.icon,
      onSelect: print.run,
      disabled: print.blocked,
    },
    plate.editable && editLink(plate.code),
    { kind: "separator" },
    copyCode(plate.code),
  ];
}

/** The plate's own page: what its cards offer right now (see plate/actions.tsx), the page's buttons, its code, then taking it apart. */
export function platePageMenu(
  plate: Pick<PlateView, "code" | "editable" | "hasFile" | "status">,
  offers: Offers,
  act: { printAgain: () => void; download: () => void },
): MenuEntry[] {
  const offered = (key: keyof Offers, icon: IconName, danger = false): MenuEntry => {
    const o = offers[key];
    return (
      o && {
        label: o.label,
        icon,
        onSelect: o.run,
        disabled: o.blocked,
        danger,
      }
    );
  };
  return [
    offered("slice", "layers"),
    offered("send", "send"),
    offered("retry", "refresh"),
    offered("resume", "play"),
    offered("pause", "pause"),
    plate.status === "printed" && {
      label: "Print again",
      icon: "refresh",
      onSelect: act.printAgain,
    },
    plate.editable && editLink(plate.code),
    offered("rename", "pencil"),
    plate.hasFile && {
      label: "Download",
      icon: "download",
      onSelect: act.download,
    },
    { kind: "separator" },
    copyCode(plate.code),
    { kind: "separator" },
    offered("stop", "stop", true),
    offered("takeApart", "trash", true),
  ];
}

/** A print listed on a plate: open it in All prints (its drawer), copy its code. */
export const plateJobMenu = (jobCode: string): MenuEntry[] => [
  {
    kind: "link",
    label: "Open in All prints",
    icon: "table",
    to: `/prints?job=${encodeURIComponent(jobCode)}`,
  },
  { kind: "separator" },
  copyCode(jobCode),
];

/** One of its parts: its code (the print's menu follows). */
export const platePartMenu = (partCode: string): MenuEntry[] => [copyCode(partCode)];
