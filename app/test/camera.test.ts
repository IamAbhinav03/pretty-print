import { execFileSync } from "node:child_process";

import { afterEach, describe, expect, it, vi } from "vitest";

import { CameraError, ffmpegSource, openCamera, runningFeeds, stopAllCameras, type CameraTarget, type SourceEvents } from "@server/bambu/camera";
import { ChamberFrames, JpegSplitter, cameraKindOf, chamberHello, mjpegPart, redact, rtspProblem, rtspUrlOf } from "@server/bambu/camera-frames";

/** A small but real-shaped JPEG: SOI, an APP0 header, a scan with stuffed FF00 and a restart marker, EOI. */
function jpeg(tag: number, { thumbnail = false } = {}): Buffer {
  const app0 = [0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00];
  // An APP1 header holding a whole little JPEG, as cameras put thumbnails in EXIF. Its FF D9 must not end the picture.
  const inner = [0xff, 0xd8, 0xff, 0xd9];
  const app1 = thumbnail ? [0xff, 0xe1, 0x00, 2 + inner.length, ...inner] : [];
  const sos = [0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00];
  const scan = [tag, 0x12, 0xff, 0x00, 0x34, 0xff, 0xd3, 0x56, 0xff, 0xff, 0x00, tag];
  return Buffer.from([0xff, 0xd8, ...app0, ...app1, ...sos, ...scan, 0xff, 0xd9]);
}

describe("JpegSplitter", () => {
  it("cuts back-to-back pictures apart, however the bytes arrive", () => {
    const pictures = [jpeg(1), jpeg(2, { thumbnail: true }), jpeg(3)];
    const all = Buffer.concat([Buffer.from([0x00, 0x13]), ...pictures]);
    for (const size of [1, 3, 7, 64, all.length]) {
      const got: Buffer[] = [];
      const splitter = new JpegSplitter((j) => got.push(j));
      for (let i = 0; i < all.length; i += size) splitter.push(all.subarray(i, i + size));
      expect(got).toEqual(pictures);
    }
  });

  it("keeps a picture whose header holds a thumbnail in one piece", () => {
    const got: Buffer[] = [];
    new JpegSplitter((j) => got.push(j)).push(jpeg(9, { thumbnail: true }));
    expect(got).toHaveLength(1);
    expect(got[0]!.length).toBe(jpeg(9, { thumbnail: true }).length);
  });

  it("skips rubbish between pictures", () => {
    const got: Buffer[] = [];
    const splitter = new JpegSplitter((j) => got.push(j));
    splitter.push(Buffer.concat([jpeg(1), Buffer.from("noise"), jpeg(2)]));
    expect(got).toEqual([jpeg(1), jpeg(2)]);
  });
});

describe("ChamberFrames", () => {
  const framed = (j: Buffer) => {
    const header = Buffer.alloc(16);
    header.writeUInt32LE(j.length, 0);
    header.writeUInt32LE(1, 8);
    return Buffer.concat([header, j]);
  };

  it("reads length-prefixed pictures, split anywhere", () => {
    const all = Buffer.concat([framed(jpeg(1)), framed(jpeg(2))]);
    for (const size of [1, 5, 16, 17, all.length]) {
      const got: Buffer[] = [];
      const frames = new ChamberFrames((j) => got.push(j));
      for (let i = 0; i < all.length; i += size) frames.push(all.subarray(i, i + size));
      expect(got).toEqual([jpeg(1), jpeg(2)]);
    }
  });

  it("drops a frame that is not a JPEG and refuses a silly length", () => {
    const got: Buffer[] = [];
    const frames = new ChamberFrames((j) => got.push(j));
    frames.push(framed(Buffer.from("not a jpeg")));
    expect(got).toHaveLength(0);
    const bad = Buffer.alloc(16);
    bad.writeUInt32LE(0xffffffff, 0);
    expect(() => frames.push(bad)).toThrow();
  });
});

describe("addresses and words", () => {
  it("picks the protocol by model", () => {
    expect(cameraKindOf("Bambu Lab H2C")).toBe("rtsps");
    expect(cameraKindOf("Bambu Lab P2S")).toBe("rtsps");
    expect(cameraKindOf("Bambu Lab X1 Carbon")).toBe("rtsps");
    expect(cameraKindOf("Bambu Lab P1S")).toBe("chamber");
    expect(cameraKindOf("Bambu Lab A1 mini")).toBe("chamber");
    expect(cameraKindOf("Something new")).toBe("rtsps");
  });

  it("builds the RTSPS address from what the printer reports", () => {
    expect(rtspUrlOf(null, "192.168.1.40", "12345678")).toBe("rtsps://bblp:12345678@192.168.1.40:322/streaming/live/1");
    expect(rtspUrlOf("rtsps://10.0.0.9/streaming/live/1", "192.168.1.40", "ab/cd")).toBe("rtsps://bblp:ab%2Fcd@192.168.1.40:322/streaming/live/1");
    expect(rtspUrlOf("rtsps://10.0.0.9:8322/streaming/live/2", "printer.lan", "x")).toBe("rtsps://bblp:x@printer.lan:8322/streaming/live/2");
    expect(rtspUrlOf("disable", "192.168.1.40", "12345678")).toBeNull();
    expect(redact("rtsps://bblp:12345678@192.168.1.40:322/x")).toBe("rtsps://bblp:•••@192.168.1.40:322/x");
  });

  it("makes the 80-byte hello", () => {
    const hello = chamberHello("12345678");
    expect(hello.length).toBe(80);
    expect(hello.readUInt32LE(0)).toBe(0x40);
    expect(hello.readUInt32LE(4)).toBe(0x3000);
    expect(hello.subarray(16, 20).toString()).toBe("bblp");
    expect(hello[20]).toBe(0);
    expect(hello.subarray(48, 56).toString()).toBe("12345678");
    expect(hello[56]).toBe(0);
  });

  it("frames a part for multipart/x-mixed-replace", () => {
    const part = mjpegPart(jpeg(1), "b").toString("latin1");
    expect(part.startsWith(`--b\r\nContent-Type: image/jpeg\r\nContent-Length: ${jpeg(1).length}\r\n\r\n`)).toBe(true);
    expect(part.endsWith("\xff\xd9\r\n")).toBe(true);
  });

  it("turns ffmpeg's complaints into advice", () => {
    expect(rtspProblem("method DESCRIBE failed: 401 Unauthorized")).toMatch(/access code/);
    expect(rtspProblem("Connection to tcp://192.168.1.40:322 failed: Connection refused")).toMatch(/LAN Only Liveview/);
    expect(rtspProblem("Connection timed out")).toMatch(/did not answer/);
  });
});

/** A source the test drives by hand. */
function fakeSource() {
  const made: Array<SourceEvents & { stopped: boolean }> = [];
  const factory = (events: SourceEvents) => {
    const source = { ...events, stopped: false };
    made.push(source);
    return {
      stop() {
        source.stopped = true;
      },
    };
  };
  return { made, factory };
}

const target = (id: string, source: CameraTarget["source"]): CameraTarget => ({ id, kind: "rtsps", host: "h", accessCode: "c", url: "rtsps://x", source });

describe("one shared feed per printer", () => {
  afterEach(() => {
    stopAllCameras();
    vi.useRealTimers();
  });

  it("starts one source for several viewers and gives each every picture", async () => {
    const { made, factory } = fakeSource();
    const t = target("p1", factory);
    const a = openCamera(t);
    const b = openCamera(t);
    expect(made).toHaveLength(1);
    made[0]!.frame(jpeg(1));
    const [first, second] = await Promise.all([a, b]);
    expect(first.first).toEqual(jpeg(1));
    expect(second.first).toEqual(jpeg(1));
    const seen: number[] = [];
    first.onFrame((j) => seen.push(j[j.length - 3]!));
    second.onFrame((j) => seen.push(j[j.length - 3]!));
    made[0]!.frame(jpeg(2));
    expect(seen).toEqual([2, 2]);
    first.close();
    second.close();
  });

  it("stops the source a few seconds after the last viewer leaves, not before", async () => {
    vi.useFakeTimers();
    const { made, factory } = fakeSource();
    const t = target("p2", factory);
    const pending = openCamera(t);
    made[0]!.frame(jpeg(1));
    const session = await pending;
    session.close();
    session.close();
    await vi.advanceTimersByTimeAsync(1500);
    expect(made[0]!.stopped).toBe(false);
    // Back within the grace period: the same source carries on, and the last picture comes at once.
    const again = await openCamera(t);
    expect(made).toHaveLength(1);
    expect(again.first).toEqual(jpeg(1));
    again.close();
    await vi.advanceTimersByTimeAsync(4900);
    expect(made[0]!.stopped).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(made[0]!.stopped).toBe(true);
    expect(runningFeeds()).toBe(0);
  });

  it("passes a failure to whoever is waiting and to whoever is watching", async () => {
    const { made, factory } = fakeSource();
    const t = target("p3", factory);
    const watching = openCamera(t);
    made[0]!.frame(jpeg(1));
    const session = await watching;
    const ended = new Promise<string>((resolve) => session.onEnd(resolve));
    made[0]!.end("The printer's camera stopped sending pictures.");
    await expect(ended).resolves.toMatch(/stopped/);

    const waiting = openCamera(t);
    made[1]!.end("Turn on LAN Only Liveview.");
    await expect(waiting).rejects.toBeInstanceOf(CameraError);
    await expect(waiting).rejects.toThrow(/LAN Only Liveview/);
  });

  it("gives up on a camera that sends nothing, and lets the viewer leave early", async () => {
    vi.useFakeTimers();
    const { made, factory } = fakeSource();
    const pending = openCamera(target("p4", factory), undefined, 1000);
    const check = expect(pending).rejects.toThrow(/in time/);
    await vi.advanceTimersByTimeAsync(1001);
    await check;
    const controller = new AbortController();
    const leaving = openCamera(target("p4", factory), controller.signal);
    controller.abort();
    await expect(leaving).rejects.toThrow(/stopped watching/);
    await vi.advanceTimersByTimeAsync(5001);
    expect(made.every((s) => s.stopped)).toBe(true);
  });
});

const hasFfmpeg = (() => {
  try {
    execFileSync(process.env.FFMPEG_PATH || "ffmpeg", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

describe.skipIf(!hasFfmpeg)("through ffmpeg (a test pattern in place of a printer)", () => {
  it("turns 1080p video into JPEGs no wider than 1280, and stops when told", async () => {
    const pictures: Buffer[] = [];
    let ended: string | null = null;
    const source = ffmpegSource(["-re", "-f", "lavfi", "-i", "testsrc2=size=1920x1080:rate=30"], "test pattern", {
      frame: (j) => pictures.push(j),
      end: (e) => (ended = e),
    });
    await new Promise((resolve) => setTimeout(resolve, 1500));
    source.stop();
    expect(pictures.length).toBeGreaterThanOrEqual(4);
    expect(pictures.length).toBeLessThanOrEqual(16);
    const first = pictures[0]!;
    expect(first.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
    expect(first.subarray(-2)).toEqual(Buffer.from([0xff, 0xd9]));
    // The width, from the start-of-frame header.
    const sof = first.indexOf(Buffer.from([0xff, 0xc0]));
    expect(first.readUInt16BE(sof + 7)).toBe(1280);
    expect(first.readUInt16BE(sof + 5)).toBe(720);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(ended).toBeNull();
  });

  it("says what went wrong when the stream cannot be opened", async () => {
    const message = await new Promise<string>((resolve) => ffmpegSource(["-rtsp_transport", "tcp", "-timeout", "2000000", "-i", "rtsps://bblp:x@127.0.0.1:9/streaming/live/1"], "nowhere", { frame: () => {}, end: resolve }));
    expect(message).toMatch(/LAN Only Liveview|did not answer|stopped/);
  });
});
