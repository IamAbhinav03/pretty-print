import { Chip, type ChipTone } from "@/components/ui";
import type { PlateStatus } from "@/lib/db/schema";

export const PLATE_STATUS_LABEL: Record<PlateStatus, string> = {
  slicing: "Slicing",
  ready: "Ready to print",
  failed: "Slicing failed",
  sending: "Sending",
  printing: "Printing",
  printed: "Printed",
  cancelled: "Cancelled",
};

const TONE: Record<PlateStatus, ChipTone> = {
  slicing: "sunWash",
  ready: "aqua",
  failed: "cherry",
  sending: "sun",
  printing: "sun",
  printed: "mint",
  cancelled: "cream",
};

/** Where a plate is. The word always shows; colour only backs it up. */
export function PlateStatusChip({ status, size = "md" }: { status: PlateStatus; size?: "sm" | "md" }) {
  return (
    <Chip tone={TONE[status]} size={size}>
      {PLATE_STATUS_LABEL[status]}
    </Chip>
  );
}
