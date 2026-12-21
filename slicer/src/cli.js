import { spawn } from "node:child_process";

const BIN = process.env.BAMBU_BIN ?? "/opt/bambu-studio/bin/bambu-studio";
const LIB_DIR = process.env.BAMBU_LIB ?? "/opt/bambu-studio/bin";

/**
 * Run the Bambu Studio CLI once and collect its output.
 *
 * The environment mirrors the AppImage's own AppRun: its bundled libraries
 * first, and the C locale, without which it is known to segfault.
 */
export function runCli(args, { cwd, timeoutMs = 20 * 60_000 } = {}) {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(BIN, args, {
      cwd,
      env: { ...process.env, LD_LIBRARY_PATH: LIB_DIR, LC_ALL: "C" },
    });
    let output = "";
    const keep = (chunk) => {
      output += chunk;
      // Keep the tail: logs at debug level run to megabytes.
      if (output.length > 200_000) output = output.slice(-150_000);
    };
    child.stdout.on("data", keep);
    child.stderr.on("data", keep);
    const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ code: -1, signal: null, output: String(error), ms: Date.now() - started });
    });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      resolve({ code, signal, output, ms: Date.now() - started });
    });
  });
}

/** The CLI's version line, e.g. "BambuStudio-02.09.02.65". */
export async function cliVersion() {
  const { output } = await runCli(["--help"], { timeoutMs: 60_000 });
  const match = output.match(/BambuStudio-[\d.]+/);
  return match ? match[0] : null;
}
