import { useState, type ReactNode } from "react";

import { PixelIcon } from "./pixel/icons";
import { JOB_LABEL, JOB_TONE, LIVE, PLATE_LABEL, PLATE_TONE, TONE_CLASS, type JobStatus, type PlateStatus, type Tone } from "./status";

/** A status, as a small pixel-cornered tag with a dot and its word. */
export function Badge({ tone, live, children, size = "m" }: { tone: Tone; live?: boolean; children: ReactNode; size?: "s" | "m" }) {
  const t = TONE_CLASS[tone];
  return (
    <span
      className={`px inline-flex flex-none items-center gap-1.5 whitespace-nowrap font-semibold leading-none [--px-c:transparent] ${t.wash} ${t.text} ${
        size === "s" ? "h-5 px-1.5 text-[0.74rem]" : "h-6 px-2 text-[0.8rem]"
      }`}
    >
      <span className={`size-[6px] flex-none ${t.dot} ${live ? "motion-safe:animate-[px-blink_1s_steps(2,end)_infinite]" : ""}`} />
      {children}
    </span>
  );
}

export const JobBadge = ({ status, size }: { status: JobStatus; size?: "s" | "m" }) => (
  <Badge tone={JOB_TONE[status]} live={LIVE.has(status)} size={size}>
    {JOB_LABEL[status]}
  </Badge>
);

export const PlateBadge = ({ status, size }: { status: PlateStatus; size?: "s" | "m" }) => (
  <Badge tone={PLATE_TONE[status]} live={LIVE.has(status)} size={size}>
    {PLATE_LABEL[status]}
  </Badge>
);

/** A neutral label: material, a count, "You". */
export function Tag({ children, tone = "plain", className = "" }: { children: ReactNode; tone?: "plain" | "flame" | "link" | "dark"; className?: string }) {
  const look = {
    plain: "bg-[#efeef4] text-quiet",
    flame: "bg-flame-wash text-[#a3300f]",
    link: "bg-link-wash text-link",
    dark: "bg-text text-white",
  }[tone];
  return <span className={`px inline-flex h-5 flex-none items-center gap-1 whitespace-nowrap px-1.5 text-[0.74rem] font-semibold leading-none [--px-c:transparent] ${look} ${className}`}>{children}</span>;
}

/** A short code people quote: J-7K3QX. Click copies it. */
export function IdChip({ code, copy = true, className = "" }: { code: string; copy?: boolean; className?: string }) {
  const [copied, setCopied] = useState(false);
  const text = <span className="whitespace-nowrap font-mono text-[0.82rem] font-medium">{code}</span>;
  if (!copy) return <span className={`text-quiet ${className}`}>{text}</span>;
  return (
    <button
      type="button"
      title="Copy"
      onClick={(e) => {
        e.stopPropagation();
        void navigator.clipboard?.writeText(code);
        setCopied(true);
        setTimeout(() => setCopied(false), 1200);
      }}
      className={`group inline-flex items-center gap-1 text-quiet hover:text-text ${className}`}
    >
      {text}
      <PixelIcon name={copied ? "check" : "copy"} size={12} className={copied ? "text-done" : "opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"} />
      <span className="sr-only" aria-live="polite">
        {copied ? "Copied" : ""}
      </span>
    </button>
  );
}
