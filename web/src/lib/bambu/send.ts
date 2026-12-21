import "server-only";

import path from "node:path";

import { Client } from "basic-ftp";

import type { PrinterLink } from "./link";

export type PrintOptions = {
  host: string;
  accessCode: string;
  /** The sliced .gcode.3mf on the data volume. */
  localFile: string;
  /** Shown on the printer and reported back as subtask_name. */
  taskName: string;
  /** ams_mapping index, or null to print from the external spool. */
  amsTray: number | null;
  bedType: string;
  bedLevelling: boolean;
  flowCali: boolean;
  timelapse: boolean;
};

/**
 * Copy the file to the printer over implicit FTPS (port 990, user bblp).
 * The printer requires the data connection to resume the control
 * connection's TLS session, which basic-ftp does.
 */
export async function uploadToPrinter(host: string, accessCode: string, localFile: string, remoteName: string) {
  const client = new Client(60_000);
  try {
    await client.access({
      host,
      port: 990,
      user: "bblp",
      password: accessCode,
      secure: "implicit",
      secureOptions: { rejectUnauthorized: false },
    });
    await client.uploadFrom(localFile, remoteName);
  } catch (error) {
    const message = (error as Error).message ?? String(error);
    if (/530|login/i.test(message)) throw new Error("The printer refused the access code for file upload.");
    if (/ECONNREFUSED|ETIMEDOUT|EHOSTUNREACH/.test(message)) throw new Error("Could not reach the printer's file server (port 990).");
    if (/550|No space|storage/i.test(message)) throw new Error("The printer could not store the file. Is its storage full or missing?");
    throw new Error(`Upload failed: ${message}`);
  } finally {
    client.close();
  }
}

const BED: Record<string, string> = {
  "Textured PEI Plate": "textured_plate",
  "Cool Plate": "cool_plate",
  "Engineering Plate": "eng_plate",
  "High Temp Plate": "hot_plate",
};

/** Upload the plate, then tell the printer to print plate 1 of it. */
export async function uploadAndPrint(link: PrinterLink, options: PrintOptions) {
  const remoteName = `${options.taskName}.gcode.3mf`;
  await uploadToPrinter(options.host, options.accessCode, options.localFile, remoteName);
  const useAms = options.amsTray != null && options.amsTray !== 254;
  await link.publish({
    print: {
      sequence_id: String(Date.now() % 100000),
      command: "project_file",
      param: "Metadata/plate_1.gcode",
      project_id: "0",
      profile_id: "0",
      task_id: "0",
      subtask_id: "0",
      subtask_name: options.taskName,
      file: remoteName,
      url: `ftp://${remoteName}`,
      md5: "",
      bed_type: BED[options.bedType] ?? "auto",
      bed_levelling: options.bedLevelling,
      flow_cali: options.flowCali,
      vibration_cali: true,
      layer_inspect: false,
      timelapse: options.timelapse,
      use_ams: useAms,
      ams_mapping: useAms ? [options.amsTray] : [],
    },
  });
}

/** Pause, resume or stop whatever is printing. */
export function sendCommand(link: PrinterLink, action: "pause" | "resume" | "stop") {
  return link.publish({ print: { sequence_id: String(Date.now() % 100000), command: action, param: "" } });
}

export const remoteNameFor = (taskName: string) => path.basename(`${taskName}.gcode.3mf`);
