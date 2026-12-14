import { describe, expect, it } from "vitest";
import type { PublishedSkills } from "@/features/skills/skillSchema";
import { newerRevisions, selectionToSend, selectionWith, skillRow, toggleSkill, updateSkills } from "./skillSelection";

const published: PublishedSkills = {
  version: 1,
  items: [
    { name: "contacts", description: "Find people.", revision: 3 },
    { name: "client-insights", description: "Client facts.", revision: 2 },
    { name: "email-style", description: "House style.", revision: 1 },
  ],
  defaultSkills: ["contacts", "client-insights"],
};
const names = (row: ReturnType<typeof skillRow>) => row.chips.map((c) => c.name);

describe("skillRow", () => {
  it("shows the defaults as faint chips on a new chat", () => {
    const row = skillRow(null, undefined, published);
    expect(names(row)).toEqual(["contacts", "client-insights"]);
    expect(row.chips.every((c) => c.isDefault)).toBe(true);
    expect(row).toMatchObject({ none: false, unsent: false });
  });

  it("shows the streamed pins once the agent answered", () => {
    const row = skillRow(null, { mode: "custom", pins: { contacts: 2 } }, published);
    expect(row.chips).toEqual([{ name: "contacts", revision: 2, newer: 3, isDefault: false }]);
    expect(skillRow(null, { mode: "none", pins: {} }, published).none).toBe(true);
  });

  it("shows a change not sent yet, in italics", () => {
    const row = skillRow({ selection: { mode: "custom", names: ["email-style"] }, sent: false }, { mode: "defaults", pins: { contacts: 3 } }, published);
    expect(names(row)).toEqual(["email-style"]);
    expect(row.unsent).toBe(true);
    expect(skillRow({ selection: { mode: "none" }, sent: false }, undefined, published)).toMatchObject({ chips: [], none: true, unsent: true });
  });
});

describe("selectionToSend", () => {
  const streamed = { mode: "custom" as const, pins: { contacts: 2, "client-insights": 2 } };

  it("sends nothing when nothing changed", () => {
    expect(selectionToSend(null, undefined)).toBeUndefined();
    expect(selectionToSend(null, streamed)).toBeUndefined();
    expect(selectionToSend({ selection: { mode: "custom", names: ["contacts", "client-insights"] }, sent: false }, streamed)).toBeUndefined();
    expect(selectionToSend({ selection: { mode: "defaults" }, sent: false }, undefined)).toBeUndefined();
    expect(selectionToSend({ selection: { mode: "custom", names: ["contacts"] }, sent: true }, streamed)).toBeUndefined();
  });

  it("adding to the defaults sends custom with all of them", () => {
    const row = skillRow(null, undefined, published);
    const selection = toggleSkill(row, "email-style");
    expect(selection).toEqual({ mode: "custom", names: ["contacts", "client-insights", "email-style"] });
    expect(selectionToSend({ selection, sent: false }, undefined)).toEqual(selection);
  });

  it("removing the last chip sends none", () => {
    const row = skillRow(null, { mode: "custom", pins: { contacts: 3 } }, published);
    const selection = toggleSkill(row, "contacts");
    expect(selection).toEqual({ mode: "none" });
    expect(selectionToSend({ selection, sent: false }, { mode: "custom", pins: { contacts: 3 } })).toEqual({ mode: "none" });
  });

  it('"Use defaults" sends defaults', () => {
    expect(selectionToSend({ selection: { mode: "defaults" }, sent: false }, { mode: "none", pins: {} })).toEqual({ mode: "defaults" });
  });

  it("sends the update selection", () => {
    const row = skillRow(null, streamed, published);
    const selection = updateSkills(row);
    expect(selection).toEqual({ mode: "custom", names: ["contacts", "client-insights"], update: true });
    expect(selectionToSend({ selection, sent: false }, streamed)).toEqual(selection);
    // While the update waits, no chip offers it again.
    expect(skillRow({ selection, sent: false }, streamed, published).chips.some((c) => c.newer)).toBe(false);
  });
});

describe("selectionWith", () => {
  it("adds the skill to the conversation's skills, defaults included", () => {
    expect(selectionWith("m365-agent", skillRow(null, undefined, published), undefined, undefined))
      .toEqual({ mode: "custom", names: ["contacts", "client-insights", "m365-agent"] });
    const streamed = { mode: "custom" as const, pins: { contacts: 3 } };
    expect(selectionWith("m365-agent", skillRow(null, streamed, published), undefined, streamed))
      .toEqual({ mode: "custom", names: ["contacts", "m365-agent"] });
  });

  it("adds it to the user's change not sent yet", () => {
    const streamed = { mode: "custom" as const, pins: { contacts: 3 } };
    const change = { selection: { mode: "none" as const }, sent: false };
    expect(selectionWith("m365-agent", skillRow(change, streamed, published), selectionToSend(change, streamed), streamed))
      .toEqual({ mode: "custom", names: ["m365-agent"] });
  });

  it("sends nothing once it is pinned and nothing changed", () => {
    const streamed = { mode: "custom" as const, pins: { contacts: 3, "m365-agent": 1 } };
    expect(selectionWith("m365-agent", skillRow(null, streamed, published), undefined, streamed)).toBeUndefined();
  });
});

describe("newerRevisions", () => {
  it("lists the pinned skills with a newer published revision", () => {
    expect(newerRevisions({ contacts: 2, "client-insights": 2, gone: 1 }, published)).toEqual({ contacts: 3 });
    expect(newerRevisions({ contacts: 3 }, published)).toEqual({});
    expect(newerRevisions({ contacts: 1 }, undefined)).toEqual({});
  });
});
