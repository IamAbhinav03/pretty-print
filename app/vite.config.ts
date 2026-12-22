import path from "node:path";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const at = (dir: string) => path.resolve(import.meta.dirname, "src", dir);

export default defineConfig({
  root: "src/client",
  publicDir: path.resolve(import.meta.dirname, "public"),
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@client": at("client"), "@server": at("server"), "@shared": at("shared") },
  },
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/client"),
    emptyOutDir: true,
    // three.js alone is past the default 500 kB; it is split off and loaded only by the 3D screens.
    chunkSizeWarningLimit: 1200,
  },
  server: {
    port: 5173,
    proxy: { "/api": process.env.API_URL ?? "http://localhost:3000" },
  },
  test: {
    root: import.meta.dirname,
    include: ["test/**/*.test.ts"],
  },
});
