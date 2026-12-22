/*
 * The pure half of the printers' cameras: which way each model sends
 * pictures, the address to ask, and cutting a byte stream into JPEG frames.
 * The processes and sockets are in camera.ts.
 *
 *   rtsps    X1, H2 (H2C, H2D, H2S), P2S and newer: H.264 over RTSPS on port
 *            322, path /streaming/live/1, user bblp. Needs "LAN Only Liveview"
 *            on, on the printer. ffmpeg turns it into JPEGs.
 *   chamber  P1 and A1 series: one JPEG every second or so, over TLS on port
 *            6000, after an 80-byte hello carrying the access code.
 *
 * Sources: ha-bambulab (pybambu models.py supports_feature CAMERA_RTSP /
 * CAMERA_IMAGE, bambu_client.py ChamberImageThread, utils.py
 * get_authenticated_rtsp_url), Bambu's printer network ports wiki.
 */

export type CameraKind = "rtsps" | "chamber";

/** How a model sends its camera. Unknown models get RTSPS, which every recent printer speaks. */
export function cameraKindOf(model: string): CameraKind {
  return /\b(P1P|P1S|P1|A1|A1 ?mini|A2L?)\b/i.test(model) ? "chamber" : "rtsps";
}

/**
 * The stream address with the login in it. `reported` is the printer's own
 * ipcam.rtsp_url from its status report: "disable" means LAN Only Liveview is
 * off (null back). Its host is replaced by the one we reach it at.
 */
export function rtspUrlOf(reported: string | null | undefined, host: string, accessCode: string): string | null {
  if (reported === "disable") return null;
  let path = "/streaming/live/1";
  let port = 322;
  if (reported) {
    try {
      const url = new URL(reported);
      if (url.protocol === "rtsps:" || url.protocol === "rtsp:") {
        if (url.pathname && url.pathname !== "/") path = url.pathname;
        if (url.port) port = Number(url.port);
      }
    } catch {
      // Not a URL: use the usual one.
    }
  }
  const at = host.includes(":") && !host.startsWith("[") ? `[${host}]` : host;
  return `rtsps://bblp:${encodeURIComponent(accessCode)}@${at}:${port}${path}`;
}

/** The address with the access code hidden, for logs. */
export const redact = (url: string) => url.replace(/\/\/([^:/@]+):[^@]*@/, "//$1:•••@");

/**
 * The hello the P1 and A1 cameras want before they send anything: four
 * little-endian words (0x40, 0x3000, 0, 0), then "bblp" and the access code,
 * each in 32 bytes padded with zeros.
 */
export function chamberHello(accessCode: string): Buffer {
  const hello = Buffer.alloc(80);
  hello.writeUInt32LE(0x40, 0);
  hello.writeUInt32LE(0x3000, 4);
  hello.write("bblp", 16, 32, "ascii");
  hello.write(accessCode.slice(0, 32), 48, 32, "ascii");
  return hello;
}

const MAX_FRAME = 8 * 1024 * 1024;

/**
 * The P1 and A1 camera's stream: a 16-byte header whose first four bytes
 * are the picture's length (little-endian), then the JPEG. Feed it chunks
 * as they come; it calls back once per whole picture.
 */
export class ChamberFrames {
  private buffer: Buffer = Buffer.alloc(0);

  constructor(private readonly onFrame: (jpeg: Buffer) => void) {}

  push(chunk: Buffer) {
    this.buffer = this.buffer.length ? Buffer.concat([this.buffer, chunk]) : chunk;
    for (;;) {
      if (this.buffer.length < 16) return;
      const size = this.buffer.readUInt32LE(0);
      if (size === 0 || size > MAX_FRAME) throw new Error("The camera sent something that is not a picture.");
      if (this.buffer.length < 16 + size) return;
      const jpeg = this.buffer.subarray(16, 16 + size);
      this.buffer = this.buffer.subarray(16 + size);
      if (jpeg[0] === 0xff && jpeg[1] === 0xd8 && jpeg[size - 2] === 0xff && jpeg[size - 1] === 0xd9) this.onFrame(Buffer.from(jpeg));
    }
  }
}

/**
 * Cuts a run of JPEGs back to back (ffmpeg's "-f mjpeg" output) into single
 * pictures. It walks the markers rather than looking for FF D9, so a
 * thumbnail tucked inside a picture's header does not end it early.
 */
export class JpegSplitter {
  private buffer: Buffer = Buffer.alloc(0);
  /** Where reading stopped in `buffer`, so each byte is looked at once. */
  private at = 0;
  /** Inside the compressed data (after the start-of-scan header), where markers are FF then anything but 00 or D0–D7. */
  private inScan = false;

  constructor(private readonly onFrame: (jpeg: Buffer) => void) {}

  push(chunk: Buffer) {
    this.buffer = this.buffer.length ? Buffer.concat([this.buffer, chunk]) : chunk;
    for (;;) {
      const end = this.next();
      if (end === null) break;
      this.onFrame(Buffer.from(this.buffer.subarray(0, end)));
      this.buffer = this.buffer.subarray(end);
      this.at = 0;
      this.inScan = false;
    }
    if (this.buffer.length > MAX_FRAME) this.reset();
  }

  private reset() {
    this.buffer = Buffer.alloc(0) as Buffer;
    this.at = 0;
    this.inScan = false;
  }

  /** The end of the first whole picture in the buffer, or null for "not yet". */
  private next(): number | null {
    const b = this.buffer;
    if (this.at === 0) {
      // Skip anything before a start of image.
      const start = b.indexOf(Buffer.from([0xff, 0xd8]));
      if (start < 0) {
        this.buffer = b.subarray(Math.max(0, b.length - 1));
        return null;
      }
      if (start > 0) this.buffer = b.subarray(start);
      this.at = 2;
      return this.next();
    }
    while (this.at < b.length) {
      if (this.inScan) {
        const ff = b.indexOf(0xff, this.at);
        if (ff < 0 || ff + 1 >= b.length) {
          this.at = ff < 0 ? b.length : ff;
          return null;
        }
        const marker = b[ff + 1]!;
        if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0xff) {
          this.at = marker === 0xff ? ff + 1 : ff + 2;
          continue;
        }
        if (marker === 0xd9) return ff + 2;
        // Another header in the middle (a progressive picture's next scan).
        this.inScan = false;
        this.at = ff;
        continue;
      }
      // Between headers: FF, a marker, and for most a two-byte length.
      if (this.at + 1 >= b.length) return null;
      if (b[this.at] !== 0xff) {
        // Not where a header should be: give up on this picture and look for the next.
        this.buffer = b.subarray(this.at);
        this.at = 0;
        return this.next();
      }
      const marker = b[this.at + 1]!;
      if (marker === 0xff) {
        this.at += 1;
        continue;
      }
      if (marker === 0xd9) return this.at + 2;
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        this.at += 2;
        continue;
      }
      if (this.at + 3 >= b.length) return null;
      const length = b.readUInt16BE(this.at + 2);
      if (this.at + 2 + length > b.length) return null;
      this.at += 2 + length;
      if (marker === 0xda) this.inScan = true;
    }
    return null;
  }
}

/** One part of a multipart/x-mixed-replace response: the headers and the picture. */
export function mjpegPart(jpeg: Buffer, boundary: string): Buffer {
  return Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Type: image/jpeg\r\nContent-Length: ${jpeg.length}\r\n\r\n`), jpeg, Buffer.from("\r\n")]);
}

/** What went wrong with an RTSPS stream, in words, from what ffmpeg said. */
export function rtspProblem(stderr: string): string {
  if (/401|unauthori[sz]ed/i.test(stderr)) return "The printer's camera refused the access code. If it was reset on the printer, type the new one.";
  if (/connection refused/i.test(stderr))
    return "The printer's camera is not taking visitors. On the printer's screen, open Settings, then Network, and turn on LAN Only Liveview.";
  if (/timed out|timeout|no route|unreachable|network is down/i.test(stderr)) return "The printer's camera did not answer. Check it is switched on and on the same network.";
  if (/404|not found/i.test(stderr)) return "The printer did not offer a camera stream at the usual address.";
  if (/tls|ssl|handshake/i.test(stderr)) return "The printer's camera would not set up a secure connection.";
  return "The printer's camera stopped sending pictures.";
}
