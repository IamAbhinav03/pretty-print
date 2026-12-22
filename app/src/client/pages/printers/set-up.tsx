import { useState, type FormEvent } from "react";

import { Button } from "@client/components/button";
import { Dialog } from "@client/components/dialog";
import { Dropdown } from "@client/components/dropdown";
import { TextBox } from "@client/components/fields";
import { useNotes } from "@client/components/toast";
import { RequestError, useForgetAccessCode, useSavePrinter } from "@client/lib/data";
import type { PrinterView } from "@shared/api";
import { BED_TYPES } from "@shared/print-settings";

/** Where a printer is on the network and how to log in to it. */
export function SetUp({ printer, open, onClose }: { printer: PrinterView; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title={`Set up the ${printer.name}`}>
      <Form printer={printer} onClose={onClose} />
    </Dialog>
  );
}

/** Its own component so every opening starts from what is saved. */
function Form({ printer, onClose }: { printer: PrinterView; onClose: () => void }) {
  const { say, oops } = useNotes();
  const save = useSavePrinter();
  const forget = useForgetAccessCode();
  const [host, setHost] = useState(printer.host);
  const [serial, setSerial] = useState(printer.serial);
  const [accessCode, setAccessCode] = useState("");
  const [bedType, setBedType] = useState(printer.bedType);
  const fields = save.error instanceof RequestError ? save.error.fields : {};

  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate(
      { id: printer.id, host, serial, accessCode, bedType },
      {
        onSuccess: (saved) => {
          say(saved.configured ? `The ${saved.name} is set up. Connecting now.` : `Saved. The ${saved.name} still needs an address, serial number and access code.`);
          onClose();
        },
        onError: (error) => {
          if (!(error instanceof RequestError && Object.keys(error.fields).length)) oops(error);
        },
      },
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <p>The address, serial number and access code are in Settings, on the printer's own screen.</p>
      <TextBox label="Address" value={host} onChange={setHost} error={fields.host} placeholder="192.168.1.40" inputMode="url" spellCheck={false} />
      <TextBox label="Serial number" value={serial} onChange={setSerial} error={fields.serial} spellCheck={false} autoCapitalize="characters" />
      <div>
        <TextBox
          label="Access code"
          type="password"
          autoComplete="new-password"
          value={accessCode}
          onChange={setAccessCode}
          error={fields.accessCode}
          hint={printer.hasAccessCode ? "One is saved. Type a new one only to replace it." : "8 characters, under Network."}
        />
        {printer.hasAccessCode && (
          <button
            type="button"
            disabled={forget.isPending}
            onClick={() => forget.mutate(printer.id, { onSuccess: () => say("Forgot the access code."), onError: oops })}
            className="min-h-[44px] border-0 bg-transparent p-0 font-bold underline decoration-dashed decoration-2 underline-offset-[6px]"
          >
            Forget the saved code
          </button>
        )}
      </div>
      <Dropdown label="Plate on the bed" value={bedType} onChange={setBedType} options={BED_TYPES.map((b) => ({ value: b as string, label: b }))} />
      <Button type="submit" kind="main" size="l" busy={save.isPending && "Saving"} className="self-start">
        Save
      </Button>
    </form>
  );
}
