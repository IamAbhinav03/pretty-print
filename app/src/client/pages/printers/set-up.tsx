import { useId, useState, type FormEvent } from "react";

import { RequestError, useCatalogue, useForgetAccessCode, useForgetApiKey, useSavePrinter } from "@client/lib/api";
import { IdChip } from "@client/ui/badge";
import { Button } from "@client/ui/button";
import { Checkbox } from "@client/ui/checkbox";
import { cheerBuddy, sadBuddy } from "@client/ui/creature";
import { TextField } from "@client/ui/fields";
import { Drawer } from "@client/ui/overlay";
import { PixelIcon } from "@client/ui/pixel/icons";
import { Select } from "@client/ui/select";
import { useToast } from "@client/ui/toast";
import type { PrinterInput, PrinterView } from "@shared/api";
import { mm } from "@shared/nozzles";
import { sameSize } from "@shared/nozzle-sizes";
import { BED_TYPES } from "@shared/print-settings";

import { missingOf } from "./words";

/** Where a printer is on the network and how to log in to it, in a drawer from the right. */
export function SetUp({ printer, open, onClose }: { printer: PrinterView; open: boolean; onClose: () => void }) {
  const form = useId();
  const save = useSavePrinter();
  const close = () => {
    save.reset();
    onClose();
  };
  return (
    <Drawer
      open={open}
      onClose={close}
      width="32rem"
      title={printer.configured ? `${printer.name} details` : `Set up the ${printer.name}`}
      kicker={
        <>
          <IdChip code={printer.code} />
          <span>{printer.model}</span>
        </>
      }
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button kind="main" type="submit" form={form} icon="check" busy={save.isPending && "Saving"}>
            Save
          </Button>
        </>
      }
    >
      <SetUpForm id={form} printer={printer} save={save} onDone={close} />
    </Drawer>
  );
}

/** Its own component, so every opening starts from what is saved. */
export function SetUpForm({
  id,
  printer,
  save,
  onDone,
  inline,
}: {
  id: string;
  printer: PrinterView;
  save: ReturnType<typeof useSavePrinter>;
  onDone: () => void;
  /** Shown on the page, not in a drawer: it has its own Save. */ inline?: boolean;
}) {
  const toast = useToast();
  const [host, setHost] = useState(printer.host);
  const [serial, setSerial] = useState(printer.serial);
  const [accessCode, setAccessCode] = useState("");
  const [bedType, setBedType] = useState(printer.bedType);
  const [port, setPort] = useState(printer.port ? String(printer.port) : "");
  const [apiKey, setApiKey] = useState("");
  const [camera, setCamera] = useState(printer.cameraUrl ?? "");
  const link = printer.link;
  // Printers that cannot say what nozzle is on: the sizes the makerspace has for it, picked here.
  const model = useCatalogue().data?.find((m) => m.engine === printer.engine && m.model === printer.model);
  const offered = (model?.nozzles ?? []).map((n) => n.nozzle).sort((a, b) => Number(a) - Number(b));
  const [nozzles, setNozzles] = useState<string[]>(printer.nozzles);
  const picksNozzles = !printer.reportsNozzle && offered.length > 1;
  const [forgetting, setForgetting] = useState(false);
  const fields = save.error instanceof RequestError ? save.error.fields : {};

  function submit(event: FormEvent) {
    event.preventDefault();
    const details: PrinterInput =
      link === "bambu"
        ? {
            host: host.trim(),
            serial: serial.trim(),
            accessCode: accessCode.trim(),
            bedType,
          }
        : {
            host: host.trim(),
            apiKey: apiKey.trim(),
            cameraUrl: camera.trim(),
            port: link === "moonraker" && port.trim() ? Number(port.trim()) : null,
          };
    save.mutate(
      {
        code: printer.code,
        ...details,
        ...(picksNozzles ? { nozzles } : {}),
      },
      {
        onSuccess: (saved) => {
          cheerBuddy();
          toast.say(saved.configured ? `The ${saved.name} is set up. Connecting to it now.` : `Saved. The ${saved.name} still needs ${missingOf(saved)}.`);
          onDone();
        },
        onError: (error) => {
          sadBuddy();
          if (!(error instanceof RequestError && Object.keys(error.fields).length)) toast.oops(error);
        },
      },
    );
  }

  const address = (
    <TextField
      label="Address"
      value={host}
      onChange={(e) => setHost(e.target.value)}
      error={fields.host}
      placeholder="192.168.1.40"
      hint="The printer's IP address on the makerspace network."
      inputMode="url"
      autoComplete="off"
      spellCheck={false}
    />
  );
  const secret = (
    <div className="flex flex-col gap-2">
      <TextField
        label={link === "prusalink" ? "Password" : "API key"}
        optional={link === "moonraker"}
        type="password"
        autoComplete="new-password"
        value={apiKey}
        onChange={(e) => setApiKey(e.target.value)}
        error={fields.apiKey}
        placeholder={printer.hasApiKey ? "••••••••" : link === "prusalink" ? "From the printer" : "Only if Moonraker asks for one"}
        hint={
          printer.hasApiKey
            ? "One is saved. Type a new one only to replace it."
            : link === "prusalink"
              ? "On the printer: Settings, Network. The user is maker."
              : "Leave empty when the printer is open on your network."
        }
        className="[&_input]:font-mono"
      />
      {printer.hasApiKey && <ForgetKey printer={printer} />}
    </div>
  );
  const cameraField = (
    <TextField
      label="Camera address"
      optional
      value={camera}
      onChange={(e) => setCamera(e.target.value)}
      error={fields.cameraUrl}
      placeholder={link === "prusalink" ? "rtsp://192.168.1.41/live" : "http://192.168.1.41/webcam/?action=stream"}
      hint={link === "prusalink" ? "The camera's RTSP address, if it has one." : "Found automatically if left empty."}
      autoComplete="off"
      spellCheck={false}
    />
  );

  return (
    <form id={id} onSubmit={submit} className="flex flex-col gap-6" noValidate>
      {link === "bambu" ? (
        <>
          <div className="px bg-well p-4 [--px-c:var(--color-rule)]">
            <h3 className="flex items-center gap-2 text-[0.92rem] font-bold">
              <PixelIcon name="info" size={12} className="text-link" />
              Where to find these
            </h3>
            <ol className="mb-0 mt-2.5 flex list-none flex-col gap-2 p-0 text-[0.9rem] leading-snug text-quiet">
              {[
                <>
                  On the printer's screen, open <b className="text-text">Settings</b>, then <b className="text-text">Network</b>. Turn on <b className="text-text">LAN Only Mode</b>, then{" "}
                  <b className="text-text">Developer Mode</b>.
                </>,
                <>The address and the access code are on the same screen.</>,
                <>
                  The serial number is under <b className="text-text">Settings</b>, then <b className="text-text">Device</b>.
                </>,
              ].map((step, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="grid size-[1.3rem] flex-none place-items-center rounded-[52%_48%_55%_45%/48%_55%_45%_52%] border-2 border-text bg-flame font-hand text-[0.74rem] leading-none text-on-marker">
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
            <p className="mb-0 mt-3 text-[0.84rem] text-quiet">Pretty Print must be on the same network as the printer.</p>
          </div>

          {address}
          <TextField
            label="Serial number"
            value={serial}
            onChange={(e) => setSerial(e.target.value.toUpperCase())}
            error={fields.serial}
            placeholder="0938AC4B1200123"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            className="[&_input]:font-mono"
          />
          <div className="flex flex-col gap-2">
            <TextField
              label="Access code"
              type="password"
              autoComplete="new-password"
              value={accessCode}
              onChange={(e) => setAccessCode(e.target.value)}
              error={fields.accessCode}
              placeholder={printer.hasAccessCode ? "••••••••" : "8 letters and digits"}
              hint={printer.hasAccessCode ? "One is saved. Type a new one only to replace it." : "8 characters, shown under Network. It changes if someone resets it on the printer."}
              className="[&_input]:font-mono"
            />
            {printer.hasAccessCode &&
              (forgetting ? (
                <Forget printer={printer} onClose={() => setForgetting(false)} />
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 bg-well px-3 py-1.5 text-[0.86rem]">
                  <span className="flex items-center gap-2 text-quiet">
                    <PixelIcon name="lock" size={12} />A code is saved for the {printer.name}.
                  </span>
                  <Button kind="ghost" size="s" icon="trash" onClick={() => setForgetting(true)} className="text-back-deep">
                    Forget it
                  </Button>
                </div>
              ))}
          </div>
          <Select
            label="Build plate"
            value={bedType}
            onChange={setBedType}
            options={BED_TYPES.map((b) => ({ value: b as string, label: b }))}
            hint="The plate on the printer. Slicing uses its temperatures."
          />
        </>
      ) : (
        <>
          {address}
          {link === "moonraker" && (
            <TextField
              label="Port"
              value={port}
              onChange={(e) => setPort(e.target.value.replace(/\D/g, "").slice(0, 5))}
              error={fields.port}
              placeholder="7125"
              inputMode="numeric"
              className="[&_input]:font-mono"
              hint="Moonraker's port. 7125 when left alone."
            />
          )}
          {secret}
          {cameraField}
        </>
      )}
      {picksNozzles && (
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-1 p-0 text-[0.92rem] font-bold">Nozzles</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {offered.map((size) => {
              const on = nozzles.some((s) => sameSize(s, size));
              return (
                <Checkbox
                  key={size}
                  label={mm(size)}
                  showLabel
                  checked={on}
                  // At least one stays ticked.
                  disabled={on && nozzles.length === 1}
                  onChange={(next) => setNozzles(next ? [...nozzles, size] : nozzles.filter((s) => !sameSize(s, size)))}
                />
              );
            })}
          </div>
          <p className="m-0 text-[0.84rem] text-quiet">
            The {printer.name} cannot say which nozzle is on it. Tick the sizes you have for it: plates pick one of them, and the {mm(printer.nozzle)} stays the default until you untick it.
          </p>
          {fields.nozzles && <p className="m-0 text-[0.84rem] font-semibold text-back-deep">{fields.nozzles}</p>}
        </fieldset>
      )}
      {inline && (
        <div className="flex justify-end">
          <Button kind="main" type="submit" icon="check" busy={save.isPending && "Saving"}>
            Save
          </Button>
        </div>
      )}
    </form>
  );
}

/** Forget the saved API key or password, in one tap. */
function ForgetKey({ printer }: { printer: PrinterView }) {
  const toast = useToast();
  const forget = useForgetApiKey();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 bg-well px-3 py-1.5 text-[0.86rem]">
      <span className="flex items-center gap-2 text-quiet">
        <PixelIcon name="lock" size={12} />
        One is saved for the {printer.name}.
      </span>
      <Button
        kind="ghost"
        size="s"
        icon="trash"
        busy={forget.isPending && "Forgetting"}
        onClick={() =>
          forget.mutate(printer.code, {
            onSuccess: () => toast.say(`Forgot the ${printer.name}'s ${printer.link === "prusalink" ? "password" : "key"}.`),
            onError: (e) => toast.oops(e),
          })
        }
        className="text-back-deep"
      >
        Forget it
      </Button>
    </div>
  );
}

/** Are you sure? Forgetting the code cuts the printer off until someone types it again. Asked in place, inside the drawer. */
function Forget({ printer, onClose }: { printer: PrinterView; onClose: () => void }) {
  const toast = useToast();
  const forget = useForgetAccessCode();
  return (
    <div role="alertdialog" aria-labelledby="forget-title" className="px bg-back-wash p-3.5 [--px-c:color-mix(in_srgb,var(--color-back)_25%,var(--color-back-wash))]">
      <div id="forget-title" className="flex items-center gap-2 text-[0.92rem] font-bold text-back-deep">
        <PixelIcon name="warning" size={12} />
        Forget the access code?
      </div>
      <p className="mb-0 mt-1 text-[0.86rem] leading-snug text-quiet">
        Pretty Print stops talking to the {printer.name} until someone types the code again. Do this if the code was changed on the printer.
      </p>
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <Button size="s" onClick={onClose} autoFocus>
          Keep it
        </Button>
        <Button
          size="s"
          kind="danger"
          icon="trash"
          busy={forget.isPending && "Forgetting"}
          onClick={() =>
            forget.mutate(printer.code, {
              onSuccess: () => {
                toast.say(`Forgot the ${printer.name}'s access code.`);
                onClose();
              },
              onError: (error) => toast.oops(error),
            })
          }
        >
          Forget code
        </Button>
      </div>
    </div>
  );
}
