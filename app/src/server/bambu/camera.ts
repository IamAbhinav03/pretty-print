import { spawn, type ChildProcess } from "node:child_process";
import tls from "node:tls";

import { ChamberFrames, JpegSplitter, chamberHello, mjpegPart, redact, rtspProblem, type CameraKind } from "./camera-frames";

/*
 * The printers' cameras, live. One source per printer (an ffmpeg process for
 * RTSPS, a TLS socket for the P1/A1 kind) however many people watch: each
 * picture goes to every viewer. It starts with the first viewer and stops a
 * few seconds after the last one leaves, so a page reload does not reconnect.
 */

/** A shown picture's size and pace: plenty for a glance at the bed, light on the server. */
const WIDTH = 1280;
const FPS = 8;
/** How long a source runs on with nobody watching. */
const LINGER_MS = 5_000;
/** No picture for this long and the source is given up on. */
const STALL_MS = 20_000;

const FFMPEG = process.env.FFMPEG_PATH || "ffmpeg";

/** Words fit to show. */
export class CameraError extends Error {}

export type CameraTarget = {
  /** The printer's id: one feed each. */
  id: string;
  kind: CameraKind;
  host: string;
  accessCode: string;
  /** For rtsps: the full address, login included. */
  url?: string;
  /** Where the pictures come from instead, for tests. */
  source?: SourceFactory;
};

type Viewer = { frame(jpeg: Buffer): void; end(error: string): void };
export type Source = { stop(): void };
export type SourceEvents = { frame(jpeg: Buffer): void; end(error: string): void };
export type SourceFactory = (events: SourceEvents) => Source;

/* ---------- sources ---------- */

/** Every ffmpeg we started, so none outlives the server. */
const children = new Set<ChildProcess>();
process.once("exit", () => {
  for (const child of children) child.kill("SIGKILL");
});

/** The printer's RTSPS stream: over TCP, a 10 s limit on each wait (in microseconds), no buffering for a live view. */
const rtspInput = (url: string) => ["-rtsp_transport", "tcp", "-timeout", "10000000", "-fflags", "nobuffer", "-flags", "low_delay", "-i", url];

/** ffmpeg turning some video into JPEGs, no wider than WIDTH, FPS a second. `label` names it in logs. */
export function ffmpegSource(input: string[], label: string, out: SourceEvents): Source {
  const child = spawn(
    FFMPEG,
    [
      ...["-hide_banner", "-loglevel", "error", "-nostdin"],
      ...input,
      ...["-an", "-sn", "-dn", "-vf", `fps=${FPS},scale='min(${WIDTH},iw)':-2`, "-q:v", "7", "-f", "mjpeg", "pipe:1"],
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  children.add(child);
  let stopping = false;
  let said = "";
  const splitter = new JpegSplitter(out.frame);
  child.stdout!.on("data", (chunk: Buffer) => splitter.push(chunk));
  child.stderr!.on("data", (chunk: Buffer) => {
    said = (said + chunk.toString("utf8")).slice(-4000);
  });
  child.on("error", (error: NodeJS.ErrnoException) => {
    children.delete(child);
    if (stopping) return;
    stopping = true;
    out.end(error.code === "ENOENT" ? "The camera needs ffmpeg on the server, and it is not installed." : `Could not start the camera: ${error.message}`);
  });
  child.on("exit", (code, signal) => {
    children.delete(child);
    if (stopping) return;
    stopping = true;
    if (said.trim()) console.warn(`[camera] ffmpeg for ${label} stopped (${code ?? signal}): ${redact(said.trim()).slice(-500)}`);
    out.end(rtspProblem(said));
  });
  return {
    stop() {
      stopping = true;
      const alive = () => child.exitCode === null && child.signalCode === null;
      if (!alive()) return;
      // ffmpeg 7 notes the first SIGTERM and quits cleanly on the second; SIGKILL if it hangs on.
      child.kill("SIGTERM");
      setTimeout(() => alive() && child.kill("SIGTERM"), 250).unref();
      setTimeout(() => alive() && child.kill("SIGKILL"), 1500).unref();
    },
  };
}

function chamberSource(host: string, accessCode: string, out: SourceEvents): Source {
  let done = false;
  let pictures = 0;
  const finish = (error: string) => {
    if (done) return;
    done = true;
    socket.destroy();
    out.end(error);
  };
  const frames = new ChamberFrames((jpeg) => {
    pictures += 1;
    out.frame(jpeg);
  });
  // The printer's certificate is its own, signed by Bambu; on the LAN there is nothing to check it against.
  const socket = tls.connect({ host, port: 6000, rejectUnauthorized: false, timeout: 10_000 });
  socket.on("secureConnect", () => socket.write(chamberHello(accessCode)));
  socket.on("data", (chunk: Buffer) => {
    try {
      frames.push(chunk);
    } catch (error) {
      finish((error as Error).message);
    }
  });
  socket.on("timeout", () => finish("The printer's camera did not answer. Check it is switched on and on the same network."));
  socket.on("error", (error: NodeJS.ErrnoException) =>
    finish(
      error.code === "ECONNREFUSED"
        ? "The printer's camera is not taking visitors on port 6000. Check LAN Only Mode is on."
        : error.code === "EHOSTUNREACH" || error.code === "ETIMEDOUT"
          ? "The printer's camera did not answer. Check it is switched on and on the same network."
          : `The printer's camera connection failed: ${error.message}`,
    ),
  );
  // The printer hangs up at once on a wrong access code.
  socket.on("close", () => finish(pictures === 0 ? "The printer's camera refused the access code. If it was reset on the printer, type the new one." : "The printer's camera stopped sending pictures."));
  return {
    stop() {
      done = true;
      socket.destroy();
    },
  };
}

/* ---------- one feed per printer, shared ---------- */

class Feed {
  readonly viewers = new Set<Viewer>();
  private source: Source | null = null;
  private last: { jpeg: Buffer; at: number } | null = null;
  private startedAt = 0;
  private linger: ReturnType<typeof setTimeout> | null = null;
  private watchdog: ReturnType<typeof setInterval> | null = null;
  private ended = false;

  constructor(
    readonly target: CameraTarget,
    private readonly onGone: () => void,
  ) {}

  /** Same printer, same way in. */
  sameAs(target: CameraTarget) {
    const a = this.target;
    return a.kind === target.kind && a.host === target.host && a.accessCode === target.accessCode && a.url === target.url && a.source === target.source;
  }

  join(viewer: Viewer): () => void {
    this.viewers.add(viewer);
    if (this.linger) clearTimeout(this.linger);
    this.linger = null;
    if (!this.source) this.start();
    // A picture from the last moment, so a new viewer sees something at once. Never inside join: callers are not ready yet.
    const recent = this.last && Date.now() - this.last.at < 2000 ? this.last.jpeg : null;
    if (recent) queueMicrotask(() => this.viewers.has(viewer) && viewer.frame(recent));
    return () => this.leave(viewer);
  }

  private leave(viewer: Viewer) {
    if (!this.viewers.delete(viewer) || this.viewers.size > 0 || this.ended) return;
    this.linger ??= setTimeout(() => this.close(), LINGER_MS);
  }

  private start() {
    this.startedAt = Date.now();
    const events: SourceEvents = {
      frame: (jpeg) => {
        if (this.ended) return;
        this.last = { jpeg, at: Date.now() };
        for (const viewer of this.viewers) viewer.frame(jpeg);
      },
      end: (error) => this.end(error),
    };
    const { target } = this;
    const make: SourceFactory =
      target.source ?? (target.kind === "rtsps" ? (e) => ffmpegSource(rtspInput(target.url!), redact(target.url!), e) : (e) => chamberSource(target.host, target.accessCode, e));
    this.source = make(events);
    this.watchdog = setInterval(() => {
      if (Date.now() - (this.last?.at ?? this.startedAt) > STALL_MS) {
        this.end(this.last ? "The printer's camera stopped sending pictures." : "The printer's camera did not send a picture. Check LAN Only Liveview is on.");
      }
    }, 2000);
    this.watchdog.unref();
  }

  /** The source failed (or must go): tell everyone watching, and forget this feed. */
  end(error: string) {
    if (this.ended) return;
    const viewers = [...this.viewers];
    this.close();
    for (const viewer of viewers) viewer.end(error);
  }

  /** Stop the source and forget this feed. */
  close() {
    if (this.ended) return;
    this.ended = true;
    if (this.linger) clearTimeout(this.linger);
    if (this.watchdog) clearInterval(this.watchdog);
    this.source?.stop();
    this.source = null;
    this.viewers.clear();
    this.onGone();
  }
}

const feeds = new Map<string, Feed>();

function watch(target: CameraTarget, viewer: Viewer): () => void {
  let feed = feeds.get(target.id);
  if (feed && !feed.sameAs(target)) {
    // The printer's details changed: start again with the new ones.
    feed.end("The printer's details changed. Start the camera again.");
    feed = undefined;
  }
  if (!feed) {
    const made: Feed = new Feed(target, () => {
      if (feeds.get(target.id) === made) feeds.delete(target.id);
    });
    feeds.set(target.id, made);
    feed = made;
  }
  return feed.join(viewer);
}

export type CameraSession = {
  /** The first picture. */
  first: Buffer;
  /** Every picture after it. */
  onFrame(listener: (jpeg: Buffer) => void): void;
  /** The feed died; words fit to show. */
  onEnd(listener: (error: string) => void): void;
  /** Stop watching. Safe to call more than once. */
  close(): void;
};

/**
 * Start watching a printer's camera. Resolves with the first picture, or
 * rejects with a CameraError saying what is wrong. `signal` gives up early
 * (the viewer went away).
 */
export function openCamera(target: CameraTarget, signal?: AbortSignal, timeoutMs = STALL_MS): Promise<CameraSession> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let left = false;
    let leave = () => {};
    let frameTo: ((jpeg: Buffer) => void) | null = null;
    let endTo: ((error: string) => void) | null = null;
    const close = () => {
      if (left) return;
      left = true;
      signal?.removeEventListener("abort", gone);
      clearTimeout(timer);
      leave();
    };
    const fail = (message: string) => {
      if (settled) return;
      settled = true;
      close();
      reject(new CameraError(message));
    };
    const gone = () => fail("You stopped watching.");
    const timer = setTimeout(() => fail("The printer's camera did not send a picture in time. Check LAN Only Liveview is on."), timeoutMs);
    if (signal?.aborted) return gone();
    signal?.addEventListener("abort", gone, { once: true });
    leave = watch(target, {
      frame(jpeg) {
        if (left) return;
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve({ first: jpeg, onFrame: (l) => (frameTo = l), onEnd: (l) => (endTo = l), close });
          return;
        }
        frameTo?.(jpeg);
      },
      end(error) {
        if (!settled) return fail(error);
        left = true;
        signal?.removeEventListener("abort", gone);
        endTo?.(error);
      },
    });
    if (left) leave();
  });
}

const BOUNDARY = "pretty-print-frame";

/**
 * The pictures as one never-ending response an <img> can show
 * (multipart/x-mixed-replace). Ends when the feed dies; stops watching when
 * the viewer goes (`signal`) or the response is cancelled.
 */
export function mjpegResponse(session: CameraSession, signal?: AbortSignal): Response {
  let open = true;
  const stop = () => {
    open = false;
    session.close();
  };
  const body = new ReadableStream<Uint8Array>(
    {
      start(controller) {
        const send = (jpeg: Buffer) => {
          // Someone on a slow link skips pictures rather than falling behind.
          if (open && (controller.desiredSize ?? 1) > 0) controller.enqueue(mjpegPart(jpeg, BOUNDARY));
        };
        send(session.first);
        session.onFrame(send);
        session.onEnd(() => {
          if (!open) return;
          open = false;
          controller.close();
        });
      },
      cancel: stop,
    },
    { highWaterMark: 2 },
  );
  signal?.addEventListener("abort", stop, { once: true });
  return new Response(body, {
    headers: {
      "content-type": `multipart/x-mixed-replace; boundary=${BOUNDARY}`,
      "cache-control": "no-store, no-transform",
      "x-accel-buffering": "no",
    },
  });
}

/** How many printers' cameras are running now (for tests and logs). */
export const runningFeeds = () => feeds.size;

/** Stop every camera: for tests and shutdown. */
export function stopAllCameras() {
  for (const feed of [...feeds.values()]) feed.close();
}
