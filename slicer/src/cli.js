import { spawn } from "node:child_process";

const BIN = process.env.BAMBU_BIN ?? "/opt/bambu-studio/bin/bambu-studio";
const LIB_DIR = process.env.BAMBU_LIB ?? "/opt/bambu-studio/bin";

/**
 * Run the Bambu Studio CLI once and collect its output.
 *
 * The environment mirrors the AppImage's own AppRun: its bundled libraries
 * first, and the C locale, without which it is known to segfault.
 *
 * `onOutput` hears every whole line as it comes (stdout and stderr both),
 * for following progress. The collected output keeps only its tail.
 */
export function runCli(args, { cwd, timeoutMs = 20 * 60_000, onOutput } = {}) {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(BIN, args, {
      cwd,
      env: { ...process.env, LD_LIBRARY_PATH: LIB_DIR, LC_ALL: "C" },
    });
    let output = "";
    const partial = { stdout: "", stderr: "" };
    const tell = (line) => {
      try {
        onOutput(line);
      } catch (error) {
        console.error("[slicer] progress reader broke:", error.message);
      }
    };
    const keep = (from) => (chunk) => {
      const text = String(chunk);
      output += text;
      // Keep the tail: logs at debug level run to megabytes.
      if (output.length > 200_000) output = output.slice(-150_000);
      if (!onOutput) return;
      const lines = (partial[from] + text).split("\n");
      partial[from] = lines.pop() ?? "";
      for (const line of lines) tell(line);
    };
    child.stdout.on("data", keep("stdout"));
    child.stderr.on("data", keep("stderr"));
    const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ code: -1, signal: null, output: String(error), ms: Date.now() - started });
    });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      if (onOutput) for (const rest of [partial.stdout, partial.stderr]) if (rest) tell(rest);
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
