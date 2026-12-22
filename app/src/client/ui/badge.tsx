import { useState, type ReactNode } from "react";

import { copyText, useContextMenu } from "./context-menu";
import { PixelIcon, type IconName } from "./pixel/icons";
import { JOB_LABEL, JOB_TONE, LIVE, PLATE_LABEL, PLATE_TONE, STATUS_ICON, TONE_CLASS, TONE_ICON, type JobStatus, type PlateStatus, type Tone } from "./status";

/** A small, steady tilt from the words, so a sticker sits the same way every time. */
function tiltOf(text: unknown) {
  const s = typeof text === "string" || typeof text === "number" ? String(text) : "";
  let h = 7;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) % 997;
  return `${((h % 5) - 2) * 0.8 - 0.4}deg`;
}

/** Slaps the sticker on again whenever `value` changes after the first show. */
function useSlap(value: string) {
  const [prev, setPrev] = useState(value);
  const [slap, setSlap] = useState(false);
  if (prev !== value) {
    setPrev(value);
    setSlap(true);
  }
  return slap;
}

/** A status, as a little marker sticker with its doodle and its word. */
export function Badge({ tone, live, children, size = "m", icon, slap }: { tone: Tone; live?: boolean; children: ReactNode; size?: "s" | "m"; /** The doodle; each tone has its own. */ icon?: IconName; /** Play the slap-on animation (it plays once, when set). */ slap?: boolean }) {
  const t = TONE_CLASS[tone];
  return (
    <span
      className={`px sticker inline-flex w-fit flex-none items-center gap-1 whitespace-nowrap font-semibold leading-none ${t.sticker} ${slap ? "slap" : ""} ${
        size === "s" ? "h-[1.3rem] pl-1 pr-1.5 text-[0.74rem]" : "h-6 pl-1.5 pr-2 text-[0.8rem]"
      }`}
      style={{ ["--tilt" as string]: tiltOf(children) }}
    >
      <PixelIcon name={icon ?? TONE_ICON[tone]} size={size === "s" ? 12 : 14} weight={2.8} className={live ? "motion-safe:animate-[pp-wiggle_900ms_ease-in-out_infinite]" : ""} />
      {children}
    </span>
  );
}

export function JobBadge({ status, size }: { status: JobStatus; size?: "s" | "m" }) {
  const slap = useSlap(status);
  return (
    <Badge key={status} tone={JOB_TONE[status]} icon={STATUS_ICON[status]} live={LIVE.has(status)} size={size} slap={slap}>
      {JOB_LABEL[status]}
    </Badge>
  );
}

export function PlateBadge({ status, size }: { status: PlateStatus; size?: "s" | "m" }) {
  const slap = useSlap(status);
  return (
    <Badge key={status} tone={PLATE_TONE[status]} icon={STATUS_ICON[status]} live={LIVE.has(status)} size={size} slap={slap}>
      {PLATE_LABEL[status]}
    </Badge>
  );
}

/** A neutral label: material, a count, "You". A plain sticker. */
export function Tag({ children, tone = "plain", className = "" }: { children: ReactNode; tone?: "plain" | "flame" | "link" | "dark"; className?: string }) {
  const look = {
    plain: "bg-(--ui-tag) text-quiet [--px-c:var(--ui-tag-edge)] [--px-dc:transparent]",
    flame: "bg-flame text-on-marker",
    link: "bg-link-wash text-link [--px-c:var(--color-link)] [--px-dc:var(--color-link)]",
    dark: "bg-ink text-card",
  }[tone];
  return (
    <span
      className={`px sticker inline-flex h-5 w-fit flex-none items-center gap-1 whitespace-nowrap px-1.5 text-[0.74rem] font-semibold leading-none ${look} ${className}`}
      style={{ ["--tilt" as string]: tiltOf(children) }}
    >
      {children}
    </span>
  );
}

/**
 * A warning about one thing inside a print, such as a rejected file: never its
 * status. Flat, straight and dashed red with the warning doodle, so it cannot
 * be mistaken for a status sticker, and it always says its word.
 */
export function WarnTag({ children = "Rejected", className = "" }: { children?: ReactNode; className?: string }) {
  return (
    <span
      className={`inline-flex h-5 w-fit flex-none items-center gap-1 whitespace-nowrap rounded-[5px_3px_5px_4px/4px_5px_3px_5px] border-[1.5px] border-dashed border-fail-deep bg-fail-wash px-1.5 text-[0.74rem] font-semibold leading-none text-fail-deep ${className}`}
    >
      <PixelIcon name="warning" size={12} weight={2.8} />
      {children}
    </span>
  );
}

/** A short code people quote: J-7K3QX. Click copies it; so does its right-click menu, even where it only shows the code. */
export function IdChip({ code, copy = true, className = "" }: { code: string; copy?: boolean; className?: string }) {
  const [copied, setCopied] = useState(false);
  const menu = useContextMenu([{ kind: "copy", label: `Copy ${code}`, icon: "copy", text: code }], { label: code });
  const text = <span className="whitespace-nowrap font-mono text-[0.82rem] font-medium">{code}</span>;
  if (!copy)
    return (
      <span {...menu} className={`text-quiet ${className}`}>
        {text}
      </span>
    );
  return (
    <button
      {...menu}
      type="button"
      title="Copy"
      onClick={(e) => {
        e.stopPropagation();
        void copyText(code).then((ok) => {
          if (!ok) return;
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        });
      }}
      className={`group inline-flex items-center gap-1 rounded-[6px_3px_6px_4px/4px_6px_3px_6px] text-quiet hover:text-text ${className}`}
    >
      {text}
      <PixelIcon name={copied ? "check" : "copy"} size={12} className={copied ? "text-done-deep" : "opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"} />
      <span className="sr-only" aria-live="polite">
        {copied ? "Copied" : ""}
      </span>
    </button>
  );
}
