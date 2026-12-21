"use client";

import { useState, type ReactNode } from "react";

import { Button, Modal, Segmented, SwatchPicker, useToast, type ToastTone } from "@/components/ui";

const SWATCHES = [
  { name: "Teal", hex: "#0a807c" },
  { name: "Slate", hex: "#4a5d78" },
  { name: "Bone", hex: "#f1ead9" },
  { name: "Graphite", hex: "#1b2126" },
  { name: "Cherry", hex: "#b7231f" },
  { name: "Sunshine", hex: "#f5b227" },
];

const TOASTS: Array<{ tone: ToastTone; label: string; message: string }> = [
  { tone: "info", label: "Info", message: "Sent · the admins have been told" },
  { tone: "good", label: "Good", message: "Plate sent to the P2S" },
  { tone: "warn", label: "Warn", message: "AMS has 30 g left of that PLA" },
  { tone: "error", label: "Error", message: "The slicer could not read that file" },
];

function Block({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="mt-[36px]">
      <h2 className="m-0 text-[24px] leading-tight">{title}</h2>
      {note && <p className="m-0 mt-[6px] max-w-[70ch] text-[15px] leading-[1.5] text-ink-2">{note}</p>}
      <div className="mt-[16px]">{children}</div>
    </section>
  );
}

/** The interactive half of the parts bin. */
export function DesignDemo() {
  const { toast } = useToast();
  const [material, setMaterial] = useState("PLA");
  const [colour, setColour] = useState("Teal");
  const [open, setOpen] = useState(false);

  return (
    <>
      <Block title="Choices" note="One chosen at a time; arrow keys move the choice. Chosen is cherry with cream; hover is sun.">
        <div className="flex max-w-[560px] flex-col gap-[18px]">
          <Segmented ariaLabel="Material" options={["PLA", "PETG", "TPU", "ABS"]} value={material} onChange={setMaterial} />
          <Segmented ariaLabel="Quantity" options={["1", "2", "3", "4", "6"]} defaultValue="1" />
          <SwatchPicker ariaLabel="Colour" options={SWATCHES} value={colour} onChange={setColour} />
          <p className="m-0 font-mono text-[12px] font-bold uppercase tracking-[0.08em] text-ink-3">
            Chosen: {material} in {colour}
          </p>
        </div>
      </Block>

      <Block title="Toasts and dialogs" note="Toasts confirm what just happened and who was told. Dialogs ask before anything that cannot be undone.">
        <div className="flex flex-wrap gap-[10px]">
          {TOASTS.map((t) => (
            <Button key={t.tone} variant="ghost" size="sm" onClick={() => toast(t.message, { tone: t.tone })}>
              {t.label} toast
            </Button>
          ))}
          <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
            Open dialog
          </Button>
        </div>
        <Modal
          open={open}
          onClose={() => setOpen(false)}
          title="Reject this print?"
          footer={
            <>
              <Button variant="quiet" onClick={() => setOpen(false)}>
                Keep it
              </Button>
              <Button
                onClick={() => {
                  setOpen(false);
                  toast("Rejected · the requester has been told", { tone: "good" });
                }}
              >
                Reject with remarks
              </Button>
            </>
          }
        >
          It leaves the queue. The person who sent it can still see the model and your remarks.
        </Modal>
      </Block>
    </>
  );
}
