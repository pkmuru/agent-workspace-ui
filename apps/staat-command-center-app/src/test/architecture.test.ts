import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/** Which feature may import which (docs/architecture.md, "Project structure"). Add an edge only on purpose. */
const FEATURE_DEPS: Record<string, readonly string[]> = {
  chat: ["agents", "tool-ui", "skills", "rich-content", "mcp-apps"],
  catalog: ["mcp-apps"],
  skills: ["rich-content"],
  threads: ["agents"],
  projects: ["threads"],
};
const COMMON = ["api", "auth", "config", "ui", "lib", "assets", "test"];
const CATALOG_PAGES = ["CatalogPage", "CatalogList", "CatalogPreview", "StarterChooser", "OpenApiImport"];

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)["']([^"']+)["']/g;

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(entry.name) ? [path.relative(SRC, full).split(path.sep).join("/")] : [];
  });
}

const featureOf = (p: string) => (p.startsWith("features/") ? p.split("/")[1] : null);
/** The subfolder of a feature a file is in ("features/catalog/editor/x" -> "editor"); null in the feature's root. */
function partOf(p: string): string | null {
  const segments = p.split("/");
  return segments.length > 3 ? segments[2] : null;
}

/** Why `file` may not import `target` (both relative to src/, target without extension), or null. */
function broken(file: string, target: string): string | null {
  const top = file.split("/")[0];
  const [from, to] = [featureOf(file), featureOf(target)];
  if (COMMON.includes(top) && /^(features|app)\//.test(target)) return "a common folder imports features/ or app/";
  if (file === "main.tsx" && to) return "main.tsx imports a feature (go through app/)";
  if (from && target.startsWith("app/")) return "a feature imports app/";
  if (from && to && from !== to && !FEATURE_DEPS[from]?.includes(to)) return `${from} -> ${to} is not in FEATURE_DEPS`;
  // The rest are rules between the parts of one feature.
  if (!from || from !== to) return null;
  const [partFrom, partTo] = [partOf(file), partOf(target)];
  if (from === "catalog") {
    if (partFrom === "spec" && partTo !== "spec") return "catalog/spec imports the rest of catalog";
    if (partFrom === "test-panel" && partTo === "editor") return "catalog/test-panel imports catalog/editor";
    if (partFrom && !partTo && CATALOG_PAGES.includes(path.posix.basename(target))) return "a catalog part imports a page";
  }
  if (from === "tool-ui" && partFrom && partTo && partFrom !== partTo) return "a tool folder imports another tool folder";
  return null;
}

describe("architecture", () => {
  it("keeps imports to the rules in docs/architecture.md", () => {
    const files = sourceFiles(SRC);
    expect(files.length).toBeGreaterThan(0);
    const violations: string[] = [];
    for (const file of files) {
      for (const [, spec] of fs.readFileSync(path.join(SRC, file), "utf8").matchAll(SPECIFIER)) {
        let target: string;
        if (spec.startsWith("@/")) target = spec.slice(2);
        else if (spec.startsWith(".")) {
          if (!/^\.\/[^/]+$/.test(spec)) violations.push(`${file}: "${spec}" (relative imports name a file in the same folder: "./x")`);
          target = path.posix.join(path.posix.dirname(file), spec);
        } else continue;
        const reason = broken(file, target.replace(/\.(tsx?|css)$/, ""));
        if (reason) violations.push(`${file}: "${spec}" (${reason})`);
      }
    }
    expect(violations).toEqual([]);
  });
});
