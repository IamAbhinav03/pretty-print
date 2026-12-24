import type { PrinterState } from "@shared/printer-state";
import type { TempSample } from "@shared/printer-temps";

/**
 * What the app needs from any printer, whatever it speaks. state.subtask is the
 * current job's file name without folder or extension, so it matches a plate's
 * taskName; state.gcodeState uses Bambu's words so the tracker works unchanged.
 */
export type ToolheadActionInput =
  | { kind: "pick" }
  | { kind: "park" }
  | { kind: "temp"; celsius: number }
  | { kind: "load" }
  | { kind: "unload" };

export interface Link {
  readonly kind: "bambu" | "moonraker" | "prusalink";
  state: PrinterState;
  start(): void;
  stop(): void;
  onChange(listener: (s: PrinterState) => void): () => void;
  /** Ask the printer for everything again now, reconnecting if it is not connected. */
  sync(): void;
  /** Upload a G-code file and start printing it. remoteName is the file name the printer will report back as the job (without folder). */
  printFile(localPath: string, remoteName: string): Promise<void>;
  control(action: "pause" | "resume" | "stop"): Promise<void>;
  /** Stop everything now: the printer's own emergency stop where it has one, else the nearest it offers. */
  emergencyStop(): Promise<void>;
  /** The printer's own record of its recent temperatures, when it keeps one (Moonraker keeps 20 minutes). */
  tempHistory?(): Promise<TempSample[]>;
  /** Bring the firmware back after an emergency stop (Klipper). Undefined when the printer needs no such thing. */
  firmwareRestart?(): Promise<void>;
  /** A short read-only GET of the printer's own HTTP API (for the print history's details); null when it does not answer. */
  getJson?(path: string): Promise<unknown | null>;
  /** PrusaLink and Moonraker: the head (or tail) of a file on the printer, or a thumbnail, for the print history. */
  getBytes?(path: string, bytes: number, fromEnd?: boolean): Promise<Uint8Array | null>;
  /** Optional abilities: undefined when the printer cannot. */
  home?(): Promise<void>;
  jog?(axis: "x" | "y" | "z", mm: number): Promise<void>;
  extrude?(mm: number): Promise<void>;
  setTemp?(
    heater: "nozzle" | "bed",
    celsius: number,
    tool?: number,
  ): Promise<void>;
  /** Pick up, park, heat, load or unload one toolhead of a toolchanger (0-based index). Undefined when the printer is not one. */
  toolheadAction?(index: number, action: ToolheadActionInput): Promise<void>;
  /** Wake a camera that sleeps until asked (the Snapmaker U1's). Call it again every half minute while someone watches. */
  wakeCamera?(): Promise<void>;
  /** Where its camera is, if it has one. A snapshot is a JPEG to fetch again and again. */
  camera(): Promise<
    | { kind: "mjpeg"; url: string }
    | { kind: "rtsp"; url: string }
    | { kind: "snapshot"; url: string }
    | null
  >;
}

/** A state with nothing known yet, for a link that has not heard from its printer. */
export function blankState(): PrinterState {
  return {
    connection: "connecting",
    error: null,
    lastReportAt: null,
    gcodeState: null,
    percent: null,
    remainingMinutes: null,
    layer: null,
    totalLayers: null,
    subtask: null,
    printError: null,
    nozzleTemp: null,
    bedTemp: null,
    trays: [],
    trayNow: null,
    commandsAllowed: null,
  };
}

/** "folder/P-AB12CD.gcode" → "P-AB12CD". */
export function jobName(file: unknown): string | null {
  if (typeof file !== "string" || !file) return null;
  const base = file.split("/").pop()!;
  return base.replace(/\.(gcode|gco|g|bgcode)$/i, "") || null;
}
