import { describe, expect, it } from "vitest";
import type { CatalogTool, SkillSpec, SkillSummary } from "@/features/skills/skillSchema";
import { agentIdProblem, fileOfField, nameProblem, pathProblem, referencedPaths, skillChecks, toolNameProblem } from "./skillChecks";

const good: SkillSpec = {
  name: "contacts",
  description: "Search contacts. Use when the user asks for a person.",
  instructions: "# Contacts\n\n1. Call `contacts_search`.\n2. See [the API](references/api.md).",
  files: { "references/api.md": "# API" },
  tools: [],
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
    expect(nameProblem("deleted")).not.toBeNull();
  });
});

describe("agentIdProblem", () => {
  it("follows the API's rule", () => {
    for (const id of ["staat-assist", "a", "agent.v2:prod_1", "A9", "x".repeat(128)]) expect(agentIdProblem(id)).toBeNull();
    expect(agentIdProblem("")).toBe("Enter an agent ID.");
    expect(agentIdProblem("my agent")).toBe("Letters, digits and . _ : - only, starting with a letter or digit.");
    expect(agentIdProblem("-agent")).not.toBeNull();
    expect(agentIdProblem(".agent")).not.toBeNull();
    expect(agentIdProblem("agent/1")).not.toBeNull();
    expect(agentIdProblem("x".repeat(129))).toBe("At most 128 characters.");
  });
});

describe("toolNameProblem", () => {
  it("follows the API's rule", () => {
    expect(toolNameProblem("contacts_search")).toBeNull();
    expect(toolNameProblem("Get-Order2")).toBeNull();
    expect(toolNameProblem("")).not.toBeNull();
    expect(toolNameProblem("a b")).not.toBeNull();
    expect(toolNameProblem("a.b")).not.toBeNull();
    expect(toolNameProblem("a".repeat(65))).not.toBeNull();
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
    expect(ids(spec)).toEqual(["warning:description-hint", "warning:description-when", "warning:instructions-hint", "warning:missing:templates/x.md", "warning:unused:references/api.md"]);
    expect(skillChecks({ ...spec, name: "Bad" })[0].id).toBe("name");
  });

  it("hints when the description does not say when to use the skill", () => {
    const when = (description: string) => ids({ ...good, description }).includes("warning:description-when");
    expect(when("Finds people in the directory.")).toBe(true);
    expect(when("Finds people in the directory. Use when the user names a colleague.")).toBe(false);
    expect(when("Use it for questions about a colleague's phone or office.")).toBe(false);
    expect(when("")).toBe(false); // empty is an error of its own
  });

  it("names the file a check is about", () => {
    const unused = skillChecks({ ...good, instructions: "Nothing." }).find((c) => c.id.startsWith("unused"))!;
    expect(fileOfField(unused.field)).toBe("references/api.md");
    expect(fileOfField("description")).toBeNull();
  });
});

describe("skillChecks: linked tools", () => {
  const tool = (name: string, more: Partial<CatalogTool> = {}): CatalogTool => ({ name, description: "", agentDescription: "", enabled: true, state: "published", ...more });
  const skill = (name: string, state: SkillSummary["state"]) => ({ name, state }) as SkillSummary;
  const linked = { ...good, tools: ["contacts_search"] };

  it("finds nothing when the linked tools are published and mentioned", () => {
    expect(skillChecks(linked, { tools: [tool("contacts_search")], skills: [] })).toEqual([]);
  });

  it("blocks the API's rules: name format, duplicates, more than 20", () => {
    const many = Array.from({ length: 21 }, (_, i) => `t${i}`);
    expect(ids({ ...good, tools: ["bad name", "a", "a"] })).toEqual(expect.arrayContaining(["error:tool:bad name", "error:tool-twice:a"]));
    expect(ids({ ...good, tools: many })).toContain("error:tools-count");
  });

  it("hints at a linked tool the instructions never mention, even before the catalog loads", () => {
    expect(ids({ ...good, tools: ["orders_get"] })).toEqual(["warning:tool-unmentioned:orders_get"]);
  });

  it("hints at tools not published, or disabled, in the catalog", () => {
    const spec = { ...good, instructions: "`mcp_own` `draft_tool` `off_tool`", files: {}, tools: ["mcp_own", "draft_tool", "off_tool"] };
    const catalog = [tool("draft_tool", { state: "draft" }), tool("off_tool", { enabled: false })];
    expect(ids(spec)).toEqual([]);
    expect(skillChecks(spec, { tools: catalog }).map((c) => c.id)).toEqual(["tool-unknown:mcp_own", "tool-unknown:draft_tool", "tool-disabled:off_tool"]);
  });

  it("offers to link a catalog tool the instructions mention", () => {
    const [hint] = skillChecks(good, { tools: [tool("contacts_search")] });
    expect(hint).toMatchObject({ id: "tool-unlinked:contacts_search", level: "warning", field: "instructions", link: "contacts_search" });
  });

  it("hints at a mentioned skill that is not published, not at a published one or this one", () => {
    const spec = { ...good, instructions: "Use the `kyc` skill, then the `orders` skill. See `contacts`.", files: {} };
    const skills = [skill("kyc", "draft"), skill("orders", "published"), skill("contacts", "draft")];
    expect(skillChecks(spec, { skills }).map((c) => c.id)).toEqual(["skill-unpublished:kyc"]);
  });
});
