import { type Completion, CompletionContext, type CompletionResult } from "@codemirror/autocomplete";
import { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { describe, expect, it, vi } from "vitest";
import { type ReferenceData, referenceInsert, referenceRows } from "@/features/skills/spec/skillReferences";
import type { CatalogTool, SkillSummary } from "@/features/skills/skillSchema";
import { referenceCompletions, slashAt, slashGroups } from "./referenceCompletions";

const tools: CatalogTool[] = [
  { name: "orders_get", description: "Get one order.", agentDescription: "Get one order.", enabled: true, state: "draft" },
  { name: "contacts_search", description: "Search the directory by name.", agentDescription: "Search the directory by name.", enabled: true, state: "published" },
  { name: "insights_get", description: "Client insights.", agentDescription: "Client insights.", enabled: false, state: "published" },
];
const skills = [
  { name: "kyc", description: "Know your client.", state: "draft" },
  { name: "contacts", description: "Search contacts.", state: "published" },
  { name: "me", description: "This skill.", state: "published" },
] as SkillSummary[];
const data: ReferenceData = {
  spec: { name: "me", description: "", instructions: "", files: { "references/contact-fields.md": "", "a.md": "" }, tools: ["mcp_own", "insights_get"] },
  tools,
  skills,
};
const names = (rows: { name: string }[]) => rows.map((r) => r.name);

describe("when / opens the list", () => {
  it.each([
    ["/", 0, ""],
    ["/cont", 0, "cont"],
    ["1. Find the client with /cont", 24, "cont"],
    ["tab\t/x", 4, "x"],
  ])("opens for %j", (text, offset, query) => {
    expect(slashAt(text)).toEqual({ offset, query });
  });

  it.each(["references/a.md", "see https://x", "and/or", "a /b c", "/b c"])("stays shut for %j", (text) => {
    expect(slashAt(text)).toBeNull();
  });
});

describe("the lists", () => {
  it("puts linked tools first in the skill's order, then the catalog, published first", () => {
    const rows = referenceRows("tools", data);
    expect(names(rows)).toEqual(["mcp_own", "insights_get", "contacts_search", "orders_get"]);
    expect(rows.map((r) => r.badge)).toEqual(["not in the tool catalog", "Disabled", null, "Draft"]);
    expect(rows.map((r) => r.linked)).toEqual([true, true, false, false]);
  });

  it("lists published skills, then drafts, not this one; and the files by path", () => {
    expect(names(referenceRows("skills", data))).toEqual(["contacts", "kyc"]);
    expect(names(referenceRows("files", data))).toEqual(["a.md", "references/contact-fields.md"]);
  });

  it("filters every group by name and description, and leaves out empty groups", () => {
    expect(slashGroups(data, "cont").map((g) => [g.kind, names(g.rows)])).toEqual([
      ["tools", ["contacts_search"]],
      ["skills", ["contacts"]],
      ["files", ["references/contact-fields.md"]],
    ]);
    expect(slashGroups(data, "directory").map((g) => g.kind)).toEqual(["tools"]);
    expect(slashGroups(data, "nothing")).toEqual([]);
  });
});

describe("what choosing inserts and links", () => {
  it("inserts a tool's name and links it, once", () => {
    expect(referenceInsert("tools", "orders_get", ["a"])).toEqual({ text: "`orders_get`", tools: ["a", "orders_get"] });
    const linked = ["orders_get"];
    expect(referenceInsert("tools", "orders_get", linked).tools).toBe(linked);
  });

  it("does not link a 21st tool", () => {
    const full = Array.from({ length: 20 }, (_, i) => `t${i}`);
    expect(referenceInsert("tools", "orders_get", full)).toEqual({ text: "`orders_get`", tools: full });
  });

  it("mentions a skill and links a file, linking no tool", () => {
    expect(referenceInsert("skills", "kyc", [])).toEqual({ text: "the `kyc` skill", tools: [] });
    expect(referenceInsert("files", "references/a.md", [])).toEqual({ text: "[references/a.md](references/a.md)", tools: [] });
  });
});

describe("the completion source", () => {
  const complete = (doc: string, readOnly = false) => {
    const choose = vi.fn((kind: string, name: string) => `<${kind}:${name}>`);
    const browse = vi.fn();
    const state = EditorState.create({ doc, extensions: EditorState.readOnly.of(readOnly) });
    const source = referenceCompletions({ data: () => data, choose, browse });
    const result = source(new CompletionContext(state, doc.length, false)) as CompletionResult | null;
    return { result, choose, browse };
  };
  const apply = (option: Completion, result: CompletionResult, to: number) => {
    const view = { dispatch: vi.fn() };
    (option.apply as (view: EditorView, c: Completion, from: number, to: number) => void)(view as unknown as EditorView, option, result.from, to);
    return view.dispatch.mock.calls[0][0];
  };

  it("offers the groups from the /, then Browse all references", () => {
    const { result } = complete("Use /cont");
    expect(result!.from).toBe(4);
    expect(result!.filter).toBe(false);
    expect(result!.options.map((o) => o.label)).toEqual(["contacts_search", "contacts", "references/contact-fields.md", "Browse all references…"]);
  });

  it("replaces /query with what the drawer's Insert gives", () => {
    const { result, choose } = complete("Use /cont");
    expect(apply(result!.options[0], result!, 9)).toMatchObject({ changes: { from: 4, to: 9, insert: "<tools:contacts_search>" } });
    expect(choose).toHaveBeenCalledWith("tools", "contacts_search");
  });

  it("browses on the best-matching tab, without the typed /query", () => {
    const { result, browse } = complete("/kyc");
    expect(result!.options.map((o) => o.label)).toEqual(["kyc", "Browse all references…"]);
    expect(apply(result!.options[1], result!, 4)).toMatchObject({ changes: { from: 0, to: 4, insert: "" } });
    expect(browse).toHaveBeenCalledWith("skills");
  });

  it("offers nothing in a read-only editor or without a /", () => {
    expect(complete("/cont", true).result).toBeNull();
    expect(complete("references/a.md").result).toBeNull();
  });
});
