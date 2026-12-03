import { describe, expect, it } from "vitest";
import { emptyPromptsRoute, parsePromptsRoute, type PromptsRoute, samePrompt, writePromptsRoute } from "./promptsRoute";

const parse = (search: string) => parsePromptsRoute(new URLSearchParams(search));
const list = emptyPromptsRoute();

describe("prompts route", () => {
  it("is not an Agent prompts page without ?prompts", () => {
    expect(parse("?skills&name=contacts")).toBeNull();
    expect(parse("")).toBeNull();
  });

  it.each<[string, PromptsRoute]>([
    ["prompts", list],
    ["prompts&name=workspace", { ...list, name: "workspace" }],
    ["prompts&name=default", { ...list, name: "default" }],
    ["prompts&name=workspace&tab=changes", { ...list, name: "workspace", tab: "changes" }],
    ["prompts&name=workspace&tab=history", { ...list, name: "workspace", tab: "history" }],
    ["prompts&name=workspace&tab=history&rev=2", { ...list, name: "workspace", tab: "history", revision: 2 }],
  ])("reads and writes ?%s", (search, route) => {
    expect(parse(`?${search}`)).toEqual(route);
    expect(writePromptsRoute(route)).toBe(search);
  });

  it("ignores what does not belong to the place", () => {
    expect(parse("?prompts=&tab=history&rev=2")).toEqual(list); // tabs belong to a template
    expect(parse("?prompts&name=workspace&tab=nonsense&rev=2")).toEqual({ ...list, name: "workspace" });
    expect(parse("?prompts&name=workspace&tab=history&rev=-1")).toEqual({ ...list, name: "workspace", tab: "history" });
    expect(writePromptsRoute({ ...list, tab: "history", revision: 3 })).toBe("prompts");
  });

  it("knows when the template stays the same", () => {
    const open = { ...list, name: "workspace" };
    expect(samePrompt(open, { ...open, tab: "history", revision: 2 })).toBe(true);
    expect(samePrompt(open, { ...open, name: "default" })).toBe(false);
    expect(samePrompt(open, list)).toBe(false);
    expect(samePrompt(open, null)).toBe(false);
    expect(samePrompt(list, list)).toBe(false);
  });
});
