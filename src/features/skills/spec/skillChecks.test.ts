import { describe, expect, it } from "vitest";
import type { SkillSpec } from "@/features/skills/skillSchema";
import { fileOfField, nameProblem, pathProblem, referencedPaths, skillChecks } from "./skillChecks";

const good: SkillSpec = {
  name: "contacts",
  description: "Search contacts. Use when the user asks for a person.",
  instructions: "# Contacts\n\n1. Call `contacts_search`.\n2. See [the API](references/api.md).",
  files: { "references/api.md": "# API" },
};
const ids = (spec: SkillSpec) => skillChecks(spec).map((c) => `${c.level}:${c.id}`);

describe("nameProblem", () => {
  it("follows the API's rule", () => {
    expect(nameProblem("kyc-checklist")).toBeNull();
    expect(nameProblem("a1")).toBeNull();
    expect(nameProblem("")).not.toBeNull();
    expect(nameProblem("Contacts")).not.toBeNull();
    expect(nameProblem("a--b")).not.toBeNull();
    expect(nameProblem("-a")).not.toBeNull();
    expect(nameProblem("a_b")).not.toBeNull();
    expect(nameProblem("a".repeat(65))).not.toBeNull();
    expect(nameProblem("agents")).not.toBeNull();
    expect(nameProblem("published")).not.toBeNull();
  });
});

describe("pathProblem", () => {
  it("follows the API's rule", () => {
    expect(pathProblem("references/api.md")).toBeNull();
    expect(pathProblem("notes.txt")).toBeNull();
    expect(pathProblem("")).not.toBeNull();
    expect(pathProblem("/abs.md")).not.toBeNull();
    expect(pathProblem("a//b.md")).not.toBeNull();
    expect(pathProblem("a/./b.md")).not.toBeNull();
    expect(pathProblem("../b.md")).not.toBeNull();
    expect(pathProblem("a\\b.md")).not.toBeNull();
    expect(pathProblem("SKILL.md")).not.toBeNull();
    expect(pathProblem(`${"a".repeat(198)}.md`)).not.toBeNull();
  });
});

describe("referencedPaths", () => {
  it("finds relative links and backticked paths, not URLs, anchors or tool names", () => {
    const text = "[a](references/api.md#auth) [b](./templates/reply.md) [c](https://x.y/z.md) [d](#top) `notes.txt` `contacts_search` `a b/c`";
    expect(referencedPaths(text).sort()).toEqual(["notes.txt", "references/api.md", "templates/reply.md"]);
  });
});

describe("skillChecks", () => {
  it("finds nothing in a good skill", () => {
    expect(skillChecks(good)).toEqual([]);
  });

  it("blocks an empty description and empty instructions", () => {
    expect(ids({ ...good, description: " ", instructions: "", files: {} })).toEqual(["error:description-empty", "error:instructions-empty"]);
  });

  it("blocks the API's limits", () => {
    const files = Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`f${i}.md`, "x"]));
    const spec = { ...good, description: "d".repeat(1025), instructions: `${"i".repeat(100_001)}`, files: { ...files, "../x.md": "y".repeat(100_001) } };
    const found = ids(spec);
    expect(found).toContain("error:description-long");
    expect(found).toContain("error:instructions-long");
    expect(found).toContain("error:files-count");
    expect(found).toContain("error:path:../x.md");
    expect(found).toContain("error:file-long:../x.md");
  });

  it("hints at long texts, missing files and unused files, after the errors", () => {
    const spec = { ...good, description: "d".repeat(501), instructions: `See \`templates/x.md\`.${" ".repeat(20_000)}`, files: { "references/api.md": "" } };
    expect(ids(spec)).toEqual(["warning:description-hint", "warning:instructions-hint", "warning:missing:templates/x.md", "warning:unused:references/api.md"]);
    expect(skillChecks({ ...spec, name: "Bad" })[0].id).toBe("name");
  });

  it("names the file a check is about", () => {
    const unused = skillChecks({ ...good, instructions: "Nothing." }).find((c) => c.id.startsWith("unused"))!;
    expect(fileOfField(unused.field)).toBe("references/api.md");
    expect(fileOfField("description")).toBeNull();
  });
});
