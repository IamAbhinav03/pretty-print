import { readFileSync } from "node:fs";

import type { PrinterState } from "@shared/printer-state";

import { digestHeader, parseChallenge, type DigestChallenge } from "./digest";
import type { Link } from "./types";
import { blankState, jobName } from "./types";

/** A Prusa printer (MK4, MINI, XL, CORE One) through PrusaLink's HTTP API, polled every 2 seconds. */

export type PrusaLinkConfig = { host: string; port?: number | null; apiKey: string; cameraUrl?: string | null };

type Json = Record<string, any>;
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

const STATES: Record<string, string> = {
  IDLE: "IDLE",
  READY: "IDLE",
  FINISHED: "FINISH",
  PRINTING: "RUNNING",
  PAUSED: "PAUSE",
  STOPPED: "FAILED",
  ERROR: "FAILED",
  ATTENTION: "PAUSE",
  BUSY: "PREPARE",
};

const BAD_PASSWORD = "PrusaLink did not accept the password. It is under Settings, Network on the printer.";

/** Turns PrusaLink's /api/v1/status and /api/v1/job answers into the state the rest of the app understands. */
export function prusaState(status: Json, job?: Json | null, prev?: PrinterState): PrinterState {
  const base = prev ?? blankState();
  const printer = (status?.printer ?? {}) as Json;
  const word = String(printer.state ?? "").toUpperCase();
  const j = job ?? (status?.job as Json | undefined) ?? {};
  const remaining = num(j.time_remaining);
  const file = (j.file ?? {}) as Json;
  let error: string | null = null;
  if (word === "ERROR") error = "The printer reported an error. Look at its screen.";
  if (word === "ATTENTION") error = "It needs attention at the printer.";
  return {
    ...base,
    gcodeState: STATES[word] ?? "IDLE",
    error,
    percent: num(j.progress) === null ? null : Math.round(j.progress),
    remainingMinutes: remaining === null ? null : Math.round(remaining / 60),
    // `name` is the USB stick's short 8.3 name (P-AB12~1.GCO); `display_name` is the name the file was sent with.
    subtask: jobName(file.display_name ?? file.name),
    nozzleTemp: num(printer.temp_nozzle),
    nozzleTarget: num(printer.target_nozzle),
    bedTemp: num(printer.temp_bed),
    bedTarget: num(printer.target_bed),
    trays: [],
    commandsAllowed: true,
  };
}

export class PrusaLinkLink implements Link {
  readonly kind = "prusalink" as const;
  state: PrinterState = blankState();

  /** PrusaLink has no home, jog, extrude or temperature API, so those stay undefined. */
  private listeners = new Set<(s: PrinterState) => void>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private polling = false;
  private challenge: DigestChallenge | null = null;
  private nc = 0;
  private jobId: number | null = null;
  private user: string;
  private password: string;

  constructor(private config: PrusaLinkConfig) {
    const i = config.apiKey.indexOf(":");
    this.user = i > 0 ? config.apiKey.slice(0, i) : "maker";
    this.password = i > 0 ? config.apiKey.slice(i + 1) : config.apiKey;
  }

  private get base() {
    return `http://${this.config.host}:${this.config.port ?? 80}`;
  }

  onChange(listener: (s: PrinterState) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private set(patch: Partial<PrinterState>) {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l(this.state);
  }

  start() {
    if (this.timer) return;
    void this.poll();
    this.timer = setInterval(() => void this.poll(), 2000);
  }

  /** Ask now rather than at the next tick. */
  sync() {
    if (!this.timer) return this.start();
    void this.poll();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** One request with the right credentials: none first, then digest, else the X-Api-Key of older firmware. */
  private async request(method: string, path: string, init: { headers?: Record<string, string>; body?: BodyInit; timeoutMs?: number } = {}): Promise<Response> {
    const go = (auth: Record<string, string>) =>
      fetch(`${this.base}${path}`, { method, body: init.body, headers: { ...init.headers, ...auth }, signal: AbortSignal.timeout(init.timeoutMs ?? (method === "PUT" && init.body ? 120000 : 5000)) });
    const digest = () => ({ Authorization: digestHeader({ username: this.user, password: this.password, method, uri: path, challenge: this.challenge!, nc: ++this.nc }) });

    let res = await go(this.challenge ? digest() : {});
    if (res.status !== 401) return res;
    const fresh = parseChallenge(res.headers.get("www-authenticate"));
    if (fresh) {
      // Our remembered nonce went stale, or this is the first contact.
      this.challenge = fresh;
      this.nc = 0;
      return go(digest());
    }
    return go({ "X-Api-Key": this.password });
  }

  private async poll() {
    if (this.polling) return;
    this.polling = true;
    try {
      const res = await this.request("GET", "/api/v1/status");
      if (res.status === 401 || res.status === 403) return this.set({ connection: "error", error: BAD_PASSWORD });
      if (!res.ok) return this.set({ connection: "offline", error: null });
      const status = (await res.json()) as Json;
      let job: Json | null = null;
      if (status.job) {
        const jr = await this.request("GET", "/api/v1/job");
        if (jr.ok && jr.status !== 204) job = (await jr.json().catch(() => null)) as Json | null;
      }
      this.jobId = num(job?.id) ?? num(status.job?.id);
      const next = prusaState(status, job, this.state);
      // An error from a bad password is over once it answers.
      this.set({ ...next, connection: "online", lastReportAt: Date.now() });
    } catch {
      this.set({ connection: "offline", error: null });
    } finally {
      this.polling = false;
    }
  }

  /**
   * The first bytes of a file on the printer (or the last, with fromEnd), for the print history:
   * reads no more than asked and lets go. Null on any trouble, or when the printer ignores a range from the end.
   */
  async getBytes(path: string, bytes: number, fromEnd = false): Promise<Uint8Array | null> {
    try {
      const res = await this.request("GET", path, { headers: { Range: fromEnd ? `bytes=-${bytes}` : `bytes=0-${bytes - 1}` }, timeoutMs: 30000 });
      if (!res.ok || !res.body || (fromEnd && res.status !== 206)) {
        await res.body?.cancel().catch(() => {});
        return null;
      }
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let got = 0;
      while (got < bytes) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        got += value.length;
      }
      await reader.cancel().catch(() => {});
      const all = new Uint8Array(got);
      let at = 0;
      for (const c of chunks) all.set(c, (at += c.length) - c.length);
      return all.subarray(0, Math.min(got, bytes));
    } catch {
      return null;
    }
  }

  /** A quick read for the print history; null on any trouble. */
  async getJson(path: string): Promise<unknown | null> {
    try {
      const res = await this.request("GET", path);
      return res.ok && res.status !== 204 ? await res.json() : null;
    } catch {
      return null;
    }
  }

  private fail(res: Response): never {
    if (res.status === 401 || res.status === 403) throw new Error(BAD_PASSWORD);
    throw new Error(`The printer refused (${res.status}). Is it free to print?`);
  }

  async printFile(localPath: string, remoteName: string) {
    const name = /\.[a-z0-9]+$/i.test(remoteName) ? remoteName : `${remoteName}.gcode`;
    let res: Response;
    try {
      res = await this.request("PUT", `/api/v1/files/usb/${encodeURIComponent(name)}`, {
        headers: { "Print-After-Upload": "?1", Overwrite: "?1", "Content-Type": "application/octet-stream" },
        body: readFileSync(localPath),
      });
    } catch {
      throw new Error("The printer could not be reached. Check that it is on and on the network.");
    }
    if (!res.ok) this.fail(res);
  }

  async control(action: "pause" | "resume" | "stop") {
    if (this.jobId === null) throw new Error("Nothing is printing.");
    const path = `/api/v1/job/${this.jobId}`;
    let res: Response;
    try {
      res = action === "stop" ? await this.request("DELETE", path) : await this.request("PUT", `${path}/${action}`);
    } catch {
      throw new Error("The printer could not be reached. Check that it is on and on the network.");
    }
    if (!res.ok) this.fail(res);
  }

  /** PrusaLink has no emergency stop: the nearest is stopping the job, which also lets the heaters cool. */
  async emergencyStop() {
    if (this.jobId === null) throw new Error("Nothing is running, and PrusaLink has no emergency stop. Use the reset button on the printer.");
    await this.control("stop");
  }

  async camera() {
    return this.config.cameraUrl ? { kind: "rtsp" as const, url: this.config.cameraUrl } : null;
  }
}
