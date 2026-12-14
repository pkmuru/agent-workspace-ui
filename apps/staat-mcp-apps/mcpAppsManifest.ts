import fs from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";

/** dist/mcp-apps.json: what an MCP server needs to offer every page as a ui:// resource. */
export interface McpAppsManifest {
  /** Where the pages and their assets are served from: allow it in each page's CSP (`resourceDomains`). */
  origin: string;
  pages: McpAppsPage[];
}

export interface McpAppsPage {
  /** The page's folder in pages/, and its endpoint: `/<name>/`. */
  name: string;
  /** Its resource URI, which a tool names in `_meta.ui.resourceUri`. */
  uri: string;
  /** Path of its HTML under the origin. */
  html: string;
  /** The page's `<title>`: the resource's name. */
  title: string;
  /** The page's `<meta name="description">`: the resource's description. */
  description?: string;
}

/** Every folder of `pagesDir` with an index.html, sorted: each is one MCP app. */
export function pageNames(pagesDir: string): string[] {
  return fs
    .readdirSync(pagesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(pagesDir, entry.name, "index.html")))
    .map((entry) => entry.name)
    .sort();
}

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };
const decode = (text: string) => text.replace(/&(amp|lt|gt|quot|#39);/g, (entity) => ENTITIES[entity]).trim();

/** The manifest of the pages in `pagesDir`, read from their index.html. */
export function readManifest(pagesDir: string, origin: string, uriPrefix: string): McpAppsManifest {
  const pages = pageNames(pagesDir).map((name): McpAppsPage => {
    const html = fs.readFileSync(path.join(pagesDir, name, "index.html"), "utf8");
    const title = html.match(/<title>([^<]*)<\/title>/i)?.[1];
    const description = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i)?.[1];
    return {
      name,
      uri: `${uriPrefix}${name}`,
      html: `/${name}/index.html`,
      title: title ? decode(title) : name,
      ...(description ? { description: decode(description) } : {}),
    };
  });
  return { origin, pages };
}

/** Writes mcp-apps.json next to the built pages. */
export function mcpAppsManifest(pagesDir: string, origin: string, uriPrefix: string): Plugin {
  return {
    name: "staat-mcp-apps-manifest",
    apply: "build",
    generateBundle() {
      const manifest = readManifest(pagesDir, origin, uriPrefix);
      this.emitFile({ type: "asset", fileName: "mcp-apps.json", source: `${JSON.stringify(manifest, null, 2)}\n` });
    },
  };
}
