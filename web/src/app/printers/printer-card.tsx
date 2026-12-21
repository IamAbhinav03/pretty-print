"use client";

import { useId, useState, useTransition } from "react";

import { clearAccessCode, savePrinter } from "@/app/actions/printers";
import { PrinterLive, connectionChip } from "@/components/printer-live";
import { Button, Chip, Field, Input, Panel, Select, useToast } from "@/components/ui";
import type { PrinterState } from "@/lib/bambu/link";
import { BED_TYPES } from "@/lib/print-settings";

export type PrinterView = {
  id: number;
  name: string;
  model: string;
  machinePreset: string;
  defaultProcess: string;
  bedType: string;
  volume: string;
  host: string;
  serial: string;
  hasAccessCode: boolean;
};

/** One printer: what it is, and the LAN details the portal reaches it with. */
export function PrinterCard({ printer, live }: { printer: PrinterView; live?: PrinterState }) {
  const { toast } = useToast();
  const id = useId();
  const [host, setHost] = useState(printer.host);
  const [serial, setSerial] = useState(printer.serial);
  const [accessCode, setAccessCode] = useState("");
  const [bedType, setBedType] = useState(printer.bedType);
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const configured = Boolean(printer.host && printer.serial && printer.hasAccessCode);
  const chip = connectionChip(configured, live);
  const dirty =
    host !== printer.host || serial !== printer.serial || accessCode !== "" || bedType !== printer.bedType;

  function save(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await savePrinter({ id: printer.id, host, serial, accessCode, bedType: bedType as (typeof BED_TYPES)[number] });
      if (!result.ok) {
        setError({ field: result.field, message: result.error });
        toast(result.error, { tone: "error" });
        return;
      }
      setAccessCode("");
      toast(`${printer.name} saved.`, { tone: "good" });
    });
  }

  const fieldError = (field: string) => (error?.field === field ? error.message : undefined);

  return (
    <Panel
      tone={configured ? "mint" : "cream"}
      title={printer.model}
      actions={
        <Chip tone={chip.tone} size="md">
          {chip.label}
        </Chip>
      }
      foot
    >
      <dl className="m-0 mb-[18px] grid grid-cols-[auto_1fr] gap-x-[16px] gap-y-[6px] text-[14.5px]">
        <dt className="font-mono text-[12px] font-bold uppercase tracking-[0.08em] text-ink-3">Profile</dt>
        <dd className="m-0">{printer.machinePreset}</dd>
        <dt className="font-mono text-[12px] font-bold uppercase tracking-[0.08em] text-ink-3">Build volume</dt>
        <dd className="m-0">{printer.volume}</dd>
        <dt className="font-mono text-[12px] font-bold uppercase tracking-[0.08em] text-ink-3">Default process</dt>
        <dd className="m-0">{printer.defaultProcess}</dd>
      </dl>

      {configured && (
        <div className="mb-[18px] rounded-card border-[3px] border-ink bg-cream-2 p-[14px]">
          {live ? <PrinterLive state={live} /> : <p className="m-0 text-[15px] text-ink-2">Connecting…</p>}
        </div>
      )}

      <form onSubmit={save} className="flex flex-col gap-[14px] border-t-2 border-dashed border-rule pt-[16px]">
        <div className="grid gap-[12px] sm:grid-cols-2">
          <Field label="IP address" htmlFor={`${id}-host`} error={fieldError("host")} hint="Settings → Network on the printer.">
            <Input id={`${id}-host`} value={host} onChange={(e) => setHost(e.target.value)} placeholder="192.168.1.40" autoComplete="off" className="font-mono" />
          </Field>
          <Field label="Serial number" htmlFor={`${id}-serial`} error={fieldError("serial")} hint="Settings → Device, or the sticker on the back.">
            <Input id={`${id}-serial`} value={serial} onChange={(e) => setSerial(e.target.value)} placeholder="01P00A000000000" autoComplete="off" className="font-mono uppercase" />
          </Field>
        </div>
        <Field
          label="Access code"
          htmlFor={`${id}-code`}
          error={fieldError("accessCode")}
          hint={printer.hasAccessCode ? "One is saved. Type a new one only to replace it." : "8 characters, shown under Settings → Network → LAN."}
        >
          <Input
            id={`${id}-code`}
            type="password"
            value={accessCode}
            onChange={(e) => setAccessCode(e.target.value)}
            placeholder={printer.hasAccessCode ? "••••••••" : ""}
            autoComplete="new-password"
            className="font-mono"
          />
        </Field>
        <Field label="Plate on the bed" htmlFor={`${id}-bed`} hint="Used for every plate sliced for this printer.">
          <Select id={`${id}-bed`} value={bedType} onChange={(e) => setBedType(e.target.value)}>
            {BED_TYPES.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex flex-wrap items-center gap-[10px]">
          <Button type="submit" disabled={pending || !dirty}>
            {pending ? "Saving…" : "Save"}
          </Button>
          {printer.hasAccessCode && (
            <Button
              variant="quiet"
              size="sm"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const r = await clearAccessCode(printer.id);
                  toast(r.ok ? "Access code removed." : r.error, { tone: r.ok ? "good" : "error" });
                })
              }
            >
              Forget access code
            </Button>
          )}
        </div>
      </form>
    </Panel>
  );
}
