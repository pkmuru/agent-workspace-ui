import { describe, expect, it } from "vitest";
import { fieldInsert, promptNameProblem, promptRows, sourceOf, startingTemplate, templateProblem } from "./promptRows";
import type { PromptEntry } from "./promptSchema";

const stored = (name: string, template: string, published: string | null = null): PromptEntry => ({
  name,
  draft: { name, template },
  published: published === null ? null : { name, template: published },
  state: published === null ? "draft" : published === template ? "published" : "changed",
  updatedBy: "oid-1",
  updatedByName: "Anna Admin",
  updatedAt: "2026-12-01T10:00:00Z",
  publishedBy: published === null ? null : "oid-1",
  publishedByName: published === null ? null : "Anna Admin",
  publishedAt: published === null ? null : "2026-12-01T11:00:00Z",
});

const agents = [{ id: "workspace", name: "Workspace" }, { id: "helpdesk", name: "Helpdesk" }];

describe("sourceOf", () => {
  it("follows the API's order: the agent's own published template, then default, then the built-in one", () => {
    expect(sourceOf("workspace", [])).toBe("builtin");
    expect(sourceOf("workspace", [stored("default", "D", "D")])).toBe("default");
    expect(sourceOf("workspace", [stored("default", "D", "D"), stored("workspace", "W", "W")])).toBe("own");
  });

  it("does not count a draft that was never published", () => {
    expect(sourceOf("workspace", [stored("workspace", "W")])).toBe("builtin");
    expect(sourceOf("workspace", [stored("workspace", "W"), stored("default", "D", "D")])).toBe("default");
    expect(sourceOf("default", [stored("default", "D")])).toBe("builtin");
  });

  it("says for default itself whether it is published", () => {
    expect(sourceOf("default", [stored("default", "D", "D")])).toBe("default");
    expect(sourceOf("default", [])).toBe("builtin");
  });
});

describe("promptRows", () => {
  it("lists default first, then the agents by name, then templates of agents that are not deployed here", () => {
    const rows = promptRows([stored("zeta", "Z", "Z"), stored("workspace", "W", "W")], agents);
    expect(rows.map((r) => [r.name, r.agentName, r.source, r.entry?.name ?? null])).toEqual([
      ["default", "", "builtin", null],
      ["helpdesk", "Helpdesk", "builtin", null],
      ["workspace", "Workspace", "own", "workspace"],
      ["zeta", "", "own", "zeta"],
    ]);
  });

  it("shows an id once when two assistants send the same, and never a second default", () => {
    const rows = promptRows([stored("default", "D", "D")], [...agents, { id: "workspace", name: "Workspace (copy)" }, { id: "default", name: "Odd" }]);
    expect(rows.map((r) => r.name)).toEqual(["default", "helpdesk", "workspace"]);
    expect(rows[0].entry?.name).toBe("default");
  });
});

describe("startingTemplate", () => {
  const builtinTemplate = "BUILT-IN";

  it("is what writes the agent's prompt now", () => {
    expect(startingTemplate("workspace", { items: [], builtinTemplate })).toBe("BUILT-IN");
    expect(startingTemplate("workspace", { items: [stored("default", "draft D", "published D")], builtinTemplate })).toBe("published D");
    expect(startingTemplate("workspace", { items: [stored("default", "draft D")], builtinTemplate })).toBe("BUILT-IN");
  });

  it("is the built-in template for default itself", () => {
    expect(startingTemplate("default", { items: [], builtinTemplate })).toBe("BUILT-IN");
  });
});

describe("the API's rules, before it is asked", () => {
  it("checks a template's name as the API does", () => {
    expect(promptNameProblem("workspace")).toBeNull();
    expect(promptNameProblem("default")).toBeNull();
    expect(promptNameProblem("3f2c1a9e-0000-4000-8000-000000000000")).toBeNull();
    expect(promptNameProblem("agent:one.v2")).toBeNull();
    expect(promptNameProblem("")).toMatch(/Enter/);
    expect(promptNameProblem("-agent")).toMatch(/starting with/);
    expect(promptNameProblem("my agent")).toMatch(/Letters, digits/);
    expect(promptNameProblem("published")).toMatch(/reserved/);
    expect(promptNameProblem("preview")).toMatch(/reserved/);
    expect(promptNameProblem("a".repeat(129))).toMatch(/128/);
  });

  it("refuses an empty and an over-long template", () => {
    expect(templateProblem("## Your tools")).toBeNull();
    expect(templateProblem("  \n")).toMatch(/empty/);
    expect(templateProblem("x".repeat(20_000))).toBeNull();
    expect(templateProblem("x".repeat(20_001))).toMatch(/20,001 characters; at most 20,000/);
  });

  it("writes a field as a Jinja expression", () => {
    expect(fieldInsert("agent.id")).toBe("{{ agent.id }}");
  });
});
