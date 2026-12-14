/// <reference types="vitest/config" />
import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { appsConfig } from "./apps.config.ts";
import { mcpAppsManifest, pageNames } from "./mcpAppsManifest.ts";

const here = import.meta.dirname;
const PAGES = path.join(here, "pages");

// The browser loads a page's scripts, styles and fonts from this origin while the host shows the
// page's HTML in a sandbox on another origin: so a build writes absolute asset URLs.
const origin = (process.env.MCP_APPS_ORIGIN || appsConfig.publicOrigin).replace(/\/+$/, "");
// The sandbox's origin is not ours (and is "null" without allow-same-origin): scripts and fonts
// are loaded cross-origin, so every response allows any origin. The files are public assets.
const cors = { origin: "*" };

export default defineConfig(({ command }) => ({
  root: PAGES,
  base: command === "build" ? `${origin}/` : "/",
  // Paths that would follow the root (pages/) stay in the project folder.
  cacheDir: path.join(here, "node_modules/.vite"),
  plugins: [react(), mcpAppsManifest(PAGES, origin, appsConfig.uriPrefix)],
  resolve: {
    alias: { "@": path.join(here, "src") },
    // The libraries (libs/*) are bundled from source: they must use this app's single copy.
    dedupe: ["react", "react-dom", "@mantine/core", "@mantine/hooks"],
  },
  css: { postcss: here },
  server: { port: appsConfig.port, strictPort: true, cors },
  preview: { port: appsConfig.port, strictPort: true, cors },
  build: {
    outDir: path.join(here, "dist"),
    emptyOutDir: true,
    rolldownOptions: {
      // One HTML entry per page: pages/<name>/index.html is the endpoint /<name>/.
      input: Object.fromEntries(pageNames(PAGES).map((name) => [name, path.join(PAGES, name, "index.html")])),
      output: {
        // What every page shares, in chunks of their own: a page's change keeps their file names,
        // so a browser that opened one app has them cached for all the others.
        codeSplitting: {
          groups: [
            { name: "react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 3 },
            { name: "mantine", test: /node_modules[\\/]@mantine[\\/]/, priority: 2 },
            { name: "mcp", test: /node_modules[\\/](@modelcontextprotocol|zod|@standard-schema)[\\/]/, priority: 1 },
          ],
        },
      },
    },
  },
  test: {
    root: here,
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    css: false,
    include: ["pages/**/*.test.{ts,tsx}", "src/**/*.test.{ts,tsx}", "*.test.ts"],
  },
}));
