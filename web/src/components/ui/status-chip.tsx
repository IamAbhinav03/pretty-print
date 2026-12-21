import { STATUS_HINT, STATUS_LABEL, type JobStatus } from "@/lib/status";
import { Chip, type ChipTone } from "./chip";

/**
 * Where a job is. The word is always written — colour only backs it up.
 * Rejected is cherry-dk with cream rather than ink on cherry, which is
 * too faint (3.9:1) at chip size.
 */
const STATUS_TONE: Record<JobStatus, ChipTone> = {
  in_review: "chrome",
  approved: "aqua",
  slicing: "sunWash",
  printing: "sun",
  printed: "mint",
  rejected: "cherry",
  failed: "cream",
};

export function StatusChip({
  status,
  size = "md",
  className = "",
}: {
  status: JobStatus;
  size?: "sm" | "md";
  className?: string;
}) {
  const failed = status === "failed";
  return (
    <Chip
      tone={STATUS_TONE[status]}
      size={size}
      title={STATUS_HINT[status]}
      className={`${failed ? "!bg-cream-3 !text-cherry-dk" : ""} ${className}`}
    >
      {STATUS_LABEL[status]}
    </Chip>
  );
}
