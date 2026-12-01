import { describe, expect, it } from "vitest";
import type { SkillSpec } from "@/features/skills/skillSchema";
import { bundleSummary, changedParts, sameBundle } from "./skillDiff";

const before: SkillSpec = { name: "a", description: "d", instructions: "one\ntwo", files: { "x.md": "x", "y.md": "y" }, tools: [] };

describe("skill bundle diff", () => {
  it("is empty for the same bundle", () => {
    expect(sameBundle(before, { ...before, files: { ...before.files } })).toBe(true);
    expect(changedParts(before, before)).toEqual([]);
  });

  it("lists changed parts and files added or removed", () => {
    const after = { ...before, instructions: "one\nTWO\nthree", files: { "x.md": "x2", "z.md": "z" } };
    expect(sameBundle(before, after)).toBe(false);
    expect(changedParts(before, after).map((p) => `${p.change}:${p.field}`)).toEqual([
      "changed:instructions", "changed:files.x.md", "removed:files.y.md", "added:files.z.md",
    ]);
    expect(bundleSummary(before, after)).toEqual({ added: 4, removed: 3, filesAdded: ["z.md"], filesRemoved: ["y.md"] });
  });

  it("shows the tools as a part, one tool per line, without counting it as a file", () => {
    const linked = { ...before, tools: ["a_get", "b_list"] };
    expect(sameBundle(before, linked)).toBe(false);
    expect(changedParts(before, linked)).toEqual([{ field: "tools", label: "Tools", change: "added", before: "", after: "a_get\nb_list" }]);
    expect(bundleSummary(before, linked)).toEqual({ added: 2, removed: 0, filesAdded: [], filesRemoved: [] });
    const changed = { ...before, tools: ["b_list", "c_put"] };
    expect(changedParts(linked, changed)[0]).toMatchObject({ field: "tools", change: "changed" });
    expect(bundleSummary(linked, changed)).toMatchObject({ added: 1, removed: 1 });
    expect(changedParts(linked, before)[0]).toMatchObject({ field: "tools", change: "removed" });
  });
});
