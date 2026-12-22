import { defineConfig } from "tsup";

export default defineConfig({
  entry: { main: "src/server/main.ts" },
  outDir: "dist/server",
  format: "esm",
  target: "node22",
  platform: "node",
  sourcemap: true,
  clean: true,
});
