import "server-only";

import mqtt, { type MqttClient } from "mqtt";

/**
 * One printer's MQTT session over the LAN (TLS on 8883, user "bblp", the
 * access code as password). The printer publishes partial "print" reports;
 * we merge them into one picture and ask for a full one ("pushall") on
 * connect and now and then, since partial reports can be missed.
 */

export type AmsTray = {
  /** Index for ams_mapping: unit × 4 + slot. External spool is 254. */
  index: number;
  unit: number;
  slot: number;
  type: string | null;
  /** "#RRGGBB", or null for an empty slot. */
  colour: string | null;
  /** Bambu filament id, e.g. "GFA00". */
  infoIdx: string | null;
  /** Percent left, when the AMS knows (Bambu spools). */
  remain: number | null;
  name: string | null;
};

export type PrinterState = {
  connection: "connecting" | "online" | "offline" | "error";
  error: string | null;
  lastReportAt: number | null;
  gcodeState: string | null;
  percent: number | null;
  /** Minutes left, as the printer reports it. */
  remainingMinutes: number | null;
  layer: number | null;
  totalLayers: number | null;
  subtask: string | null;
  printError: number | null;
  nozzleTemp: number | null;
  bedTemp: number | null;
  trays: AmsTray[];
  /** Tray feeding now, as an ams_mapping index, or null. */
  trayNow: number | null;
};

export type LinkConfig = { host: string; serial: string; accessCode: string };

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

/** Reports are partial: merge objects; arrays and values replace. */
function merge(target: Json, patch: Json) {
  for (const [key, value] of Object.entries(patch)) {
    if (isObject(value) && isObject(target[key])) merge(target[key] as Json, value);
    else target[key] = value;
  }
}

const num = (v: unknown) => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

/** "FF6A13FF" → "#FF6A13"; "00000000" (empty) → null. */
function colourOf(raw: unknown) {
  if (typeof raw !== "string" || raw.length < 6) return null;
  if (/^0{6,8}$/.test(raw)) return null;
  return `#${raw.slice(0, 6).toUpperCase()}`;
}

function traysOf(print: Json): AmsTray[] {
  const out: AmsTray[] = [];
  const ams = isObject(print.ams) ? print.ams : null;
  const units = Array.isArray(ams?.ams) ? (ams!.ams as Json[]) : [];
  for (const unit of units) {
    const unitId = num(unit.id) ?? 0;
    for (const tray of Array.isArray(unit.tray) ? (unit.tray as Json[]) : []) {
      const slot = num(tray.id) ?? 0;
      const type = typeof tray.tray_type === "string" && tray.tray_type ? tray.tray_type : null;
      out.push({
        index: unitId * 4 + slot,
        unit: unitId,
        slot,
        type,
        colour: type ? colourOf(tray.tray_color) : null,
        infoIdx: typeof tray.tray_info_idx === "string" && tray.tray_info_idx ? tray.tray_info_idx : null,
        remain: num(tray.remain) !== null && num(tray.remain)! >= 0 ? num(tray.remain) : null,
        name: typeof tray.tray_sub_brands === "string" && tray.tray_sub_brands ? tray.tray_sub_brands : null,
      });
    }
  }
  const vt = isObject(print.vt_tray) ? print.vt_tray : null;
  if (vt && typeof vt.tray_type === "string" && vt.tray_type) {
    out.push({
      index: 254,
      unit: -1,
      slot: 0,
      type: vt.tray_type,
      colour: colourOf(vt.tray_color),
      infoIdx: typeof vt.tray_info_idx === "string" ? vt.tray_info_idx : null,
      remain: null,
      name: "External spool",
    });
  }
  return out;
}

export class PrinterLink {
  private client: MqttClient | null = null;
  private report: Json = {};
  private pushTimer: ReturnType<typeof setInterval> | null = null;
  private listeners = new Set<(state: PrinterState) => void>();
  state: PrinterState = {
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
  };

  constructor(readonly config: LinkConfig) {}

  get requestTopic() {
    return `device/${this.config.serial}/request`;
  }

  start() {
    if (this.client) return;
    const client = mqtt.connect({
      host: this.config.host,
      port: 8883,
      protocol: "mqtts",
      username: "bblp",
      password: this.config.accessCode,
      // Printers present a self-signed certificate for their serial.
      rejectUnauthorized: false,
      reconnectPeriod: 10_000,
      connectTimeout: 8_000,
      clientId: `pretty-print-${Math.random().toString(16).slice(2, 10)}`,
    });
    this.client = client;
    client.on("connect", () => {
      this.set({ connection: "online", error: null });
      client.subscribe(`device/${this.config.serial}/report`);
      this.pushAll();
    });
    client.on("message", (_topic, payload) => this.onMessage(payload));
    client.on("error", (error) => this.set({ connection: "error", error: describe(error) }));
    client.on("close", () => {
      if (this.state.connection !== "error") this.set({ connection: "offline" });
    });
    // A full report every 5 minutes catches anything partial reports missed.
    this.pushTimer = setInterval(() => this.pushAll(), 5 * 60_000);
  }

  stop() {
    if (this.pushTimer) clearInterval(this.pushTimer);
    this.pushTimer = null;
    this.client?.end(true);
    this.client = null;
    this.set({ connection: "offline" });
  }

  onChange(listener: (state: PrinterState) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Publish a command; resolves once the broker on the printer has it. */
  publish(message: Json): Promise<void> {
    const client = this.client;
    if (!client || !client.connected) return Promise.reject(new Error("The printer is not connected."));
    return new Promise((resolve, reject) =>
      client.publish(this.requestTopic, JSON.stringify(message), { qos: 1 }, (error) => (error ? reject(error) : resolve())),
    );
  }

  pushAll() {
    this.publish({ pushing: { sequence_id: "0", command: "pushall" } }).catch(() => {});
  }

  private onMessage(payload: Buffer) {
    let message: Json;
    try {
      message = JSON.parse(payload.toString("utf8"));
    } catch {
      return;
    }
    if (!isObject(message.print)) return;
    merge(this.report, message.print as Json);
    const p = this.report;
    this.set({
      connection: "online",
      error: null,
      lastReportAt: Date.now(),
      gcodeState: typeof p.gcode_state === "string" ? p.gcode_state : null,
      percent: num(p.mc_percent),
      remainingMinutes: num(p.mc_remaining_time),
      layer: num(p.layer_num),
      totalLayers: num(p.total_layer_num),
      subtask: typeof p.subtask_name === "string" ? p.subtask_name : null,
      printError: num(p.print_error),
      nozzleTemp: num(p.nozzle_temper),
      bedTemp: num(p.bed_temper),
      trays: traysOf(p),
      trayNow: isObject(p.ams) ? num((p.ams as Json).tray_now) : null,
    });
  }

  private set(patch: Partial<PrinterState>) {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener(this.state);
  }
}

function describe(error: Error & { code?: string | number }) {
  const code = String(error.code ?? "");
  if (code === "5" || /Not authorized/i.test(error.message)) return "The printer refused the access code.";
  if (code === "ECONNREFUSED") return "Nothing is listening at that address on port 8883. Is LAN mode on?";
  if (code === "EHOSTUNREACH" || code === "ETIMEDOUT" || /timeout/i.test(error.message)) return "The printer did not answer. Check the IP address.";
  return error.message;
}
