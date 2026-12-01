import { describe, expect, it } from "vitest";
import type { SkillSpec } from "@/features/skills/skillSchema";
import { bundleSummary, changedParts, sameBundle } from "./skillDiff";

const before: SkillSpec = { name: "a", description: "d", instructions: "one\ntwo", files: { "x.md": "x", "y.md": "y" } };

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
});
