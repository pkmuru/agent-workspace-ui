import { describe, expect, it } from "vitest";
import { emptySkillsRoute, parseSkillsRoute, sameSkill, type SkillsRoute, writeSkillsRoute } from "./skillsRoute";

const parse = (search: string) => parseSkillsRoute(new URLSearchParams(search));
const list = emptySkillsRoute();

describe("skills route", () => {
  it("is not a Skills page without ?skills", () => {
    expect(parse("?catalog=tools")).toBeNull();
    expect(parse("")).toBeNull();
  });

  it.each<[string, SkillsRoute]>([
    ["skills", list],
    ["skills&q=kyc&state=changed&sort=-updated", { ...list, q: "kyc", state: "changed", sort: "-updated" }],
    ["skills&state=deleted", { ...list, state: "deleted" }],
    ["skills&tool=contacts_search", { ...list, tool: "contacts_search" }],
    ["skills=agents", { ...list, view: "agents" }],
    ["skills&name=contacts", { ...list, name: "contacts" }],
    ["skills&name=contacts&file=references%2Fapi.md", { ...list, name: "contacts", file: "references/api.md" }],
    ["skills&name=contacts&tab=edit", { ...list, name: "contacts", tab: "edit" }],
    ["skills&name=contacts&tab=edit&file=f.md&refs=tools", { ...list, name: "contacts", tab: "edit", file: "f.md", refs: "tools" }],
    ["skills&name=contacts&tab=edit&refs=files", { ...list, name: "contacts", tab: "edit", refs: "files" }],
    ["skills&name=contacts&tab=changes", { ...list, name: "contacts", tab: "changes" }],
    ["skills&name=contacts&tab=history&rev=2", { ...list, name: "contacts", tab: "history", revision: 2 }],
  ])("reads and writes ?%s", (search, route) => {
    expect(parse(`?${search}`)).toEqual(route);
    expect(writeSkillsRoute(route)).toBe(search);
  });

  it("ignores an unknown tab and a bad revision", () => {
    expect(parse("?skills&name=a&tab=nope&rev=x&refs=nope")).toEqual({ ...list, name: "a" });
  });

  it("opens a skill to read: the References drawer belongs to the editor", () => {
    expect(parse("?skills&name=a")?.tab).toBe("view");
    expect(parse("?skills&name=a&refs=tools")).toEqual({ ...list, name: "a" });
    expect(writeSkillsRoute({ ...list, name: "a", file: "f.md", refs: "tools" })).toBe("skills&name=a&file=f.md");
  });

  it("drops the list filters on a skill's page, and the file outside the Overview and the editor", () => {
    expect(writeSkillsRoute({ ...list, name: "a", q: "x", state: "draft" })).toBe("skills&name=a");
    expect(writeSkillsRoute({ ...list, name: "a", tab: "changes", file: "f.md", refs: "tools" })).toBe("skills&name=a&tab=changes");
  });

  it("treats files and tabs of one skill as the same place", () => {
    const here = { ...list, name: "a" };
    expect(sameSkill(here, { ...here, file: "f.md" })).toBe(true);
    expect(sameSkill(here, { ...here, tab: "history" })).toBe(true);
    expect(sameSkill(here, { ...list, name: "b" })).toBe(false);
    expect(sameSkill(here, list)).toBe(false);
    expect(sameSkill(here, null)).toBe(false);
  });
});
