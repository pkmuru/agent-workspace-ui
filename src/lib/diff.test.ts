import { describe, expect, it } from "vitest";
import { diffLines, foldUnchanged, summarize } from "./diff";

describe("diffLines", () => {
  it("marks added, removed and unchanged lines with their line numbers", () => {
    const lines = diffLines("a\nb\nc", "a\nB\nc\nd");
    expect(lines.map((l) => `${l.kind}:${l.text}`)).toEqual(["same:a", "del:b", "add:B", "same:c", "add:d"]);
    expect(lines[0]).toMatchObject({ left: 1, right: 1 });
    expect(lines[4]).toMatchObject({ right: 4 });
    expect(summarize(lines)).toEqual({ added: 2, removed: 1 });
  });

  it("folds long unchanged runs around the changes", () => {
    const before = Array.from({ length: 20 }, (_, i) => `l${i}`).join("\n");
    const after = before.replace("l10", "L10");
    const blocks = foldUnchanged(diffLines(before, after), 2);
    expect(blocks.map((b) => (b.kind === "fold" ? `fold ${b.count}` : b.lines.length))).toEqual(["fold 8", 6, "fold 7"]);
  });
});
