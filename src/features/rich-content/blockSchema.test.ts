import { describe, expect, it } from "vitest";
import { parseBlocks } from "./blockSchema";

const table = { type: "table", title: "P&L", rows: [{ desk: "FX", pnl: 1.2, open: true, note: null }] };
const chart = { type: "chart", kind: "bar", data: [{ month: "Jan", pnl: 3 }], x: "month", series: [{ key: "pnl" }] };

describe("parseBlocks", () => {
  it("reads one block or a list", () => {
    expect(parseBlocks(table)).toEqual([table]);
    expect(parseBlocks([table, chart])).toEqual([table, chart]);
  });

  it("reads a diagram and an image", () => {
    const blocks = parseBlocks([
      { type: "diagram", code: "flowchart LR\n A --> B" },
      { type: "image", mime: "image/png", data: "iVBORw0KGgo=", alt: "A plot" },
    ]);
    expect(blocks.map((b) => b.type)).toEqual(["diagram", "image"]);
  });

  it("leaves out what is not a block, and keeps the rest", () => {
    const blocks = parseBlocks([
      table,
      { type: "table", rows: [{ nested: { a: 1 } }] },
      { type: "chart", kind: "radar", data: [], x: "m", series: [{ key: "a" }] },
      { type: "chart", kind: "bar", data: [], x: "m", series: [] },
      { type: "image", mime: "image/svg+xml", data: "PHN2Zz4=" },
      { type: "image", mime: "image/png", url: "https://example.com/a.png" },
      { type: "unknown" },
      "text",
      null,
    ]);
    expect(blocks).toEqual([table]);
  });

  it("reads a file our API keeps, by id, and never a file at a URL", () => {
    const pptx = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
    const file = { type: "file", id: "0b6f2c1e-8d4a-4f7e-9c3b-2a1d5e6f7a8b", name: "Q3 review.pptx", mime: pptx, size: 86016, summary: "7 slides" };
    expect(parseBlocks(file)).toEqual([file]);
    const blocks = parseBlocks([
      { ...file, id: "../catalog/register" },
      { ...file, mime: "application/x-msdownload" },
      { ...file, name: "" },
      { type: "file", url: "https://example.com/deck.pptx", name: "deck.pptx", mime: pptx },
    ]);
    expect(blocks).toEqual([]);
  });

  it("is empty for a value that is no block", () => {
    expect(parseBlocks(undefined)).toEqual([]);
    expect(parseBlocks({ rows: [] })).toEqual([]);
  });
});
