/// <reference types="vitest/config" />
import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": r("./src") } },
  server: { port: 5173, strictPort: true },
  build: {
    rolldownOptions: {
      // MSAL v5 needs a separate redirect-bridge page next to the app.
      input: { main: r("./index.html"), redirect: r("./redirect.html") },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    css: false,
    // The editors' interaction tests take about 2 s alone and more when every file runs at once.
    testTimeout: 15_000,
  },
});
