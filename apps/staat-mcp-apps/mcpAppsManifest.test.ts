import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { pageNames, readManifest } from "./mcpAppsManifest";

let dir: string;
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

function pages(files: Record<string, string>): string {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "mcp-apps-"));
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  }
  return dir;
}

describe("the pages manifest", () => {
  it("lists every folder with an index.html, sorted", () => {
    const root = pages({ "orders/index.html": "<title>Orders</title>", "hello/index.html": "", "shared/util.ts": "", "notes.md": "" });
    expect(pageNames(root)).toEqual(["hello", "orders"]);
  });

  it("gives each page its URI, HTML path, title and description", () => {
    const root = pages({
      "hello/index.html": '<head><meta name="description" content="Greets &amp; waves" /><title> Hello </title></head>',
      "plain/index.html": "<head></head>",
    });
    expect(readManifest(root, "https://apps.example.com", "ui://staat/")).toEqual({
      origin: "https://apps.example.com",
      pages: [
        { name: "hello", uri: "ui://staat/hello", html: "/hello/index.html", title: "Hello", description: "Greets & waves" },
        { name: "plain", uri: "ui://staat/plain", html: "/plain/index.html", title: "plain" },
      ],
    });
  });
});
