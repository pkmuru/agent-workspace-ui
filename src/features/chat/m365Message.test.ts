import { describe, expect, it } from "vitest";
import { m365AgentOf, m365SkillSelection, withM365Agent, withoutM365Agent } from "./m365Message";

describe("withM365Agent", () => {
  it("puts the agent's line before the text", () => {
    expect(withM365Agent("What is our leave policy?", { id: "T_1", name: "HR Assistant" }, "Europe/Zurich")).toBe(
      '<m365_agent id="T_1" name="HR Assistant" time_zone="Europe/Zurich"/>\n\nWhat is our leave policy?',
    );
  });

  it("leaves the name out until it is known, and keeps a name from ending the line", () => {
    expect(withM365Agent("Hi", { id: "T_1" }, "UTC")).toBe('<m365_agent id="T_1" time_zone="UTC"/>\n\nHi');
    expect(withM365Agent("Hi", { id: "T_1", name: 'The "HR"\nbot />' }, "UTC")).toBe(
      '<m365_agent id="T_1" name="The HR bot /" time_zone="UTC"/>\n\nHi',
    );
  });
});

describe("withoutM365Agent", () => {
  it("gives back what the user wrote", () => {
    const text = "Line one\n\n<m365_agent id=\"x\"/> stays";
    expect(withoutM365Agent(withM365Agent(text, { id: "T_1", name: "HR" }, "UTC"))).toBe(text);
  });

  it("leaves other messages as they are", () => {
    expect(withoutM365Agent("Hello")).toBe("Hello");
    expect(withoutM365Agent('Look: <m365_agent id="T_1"/>')).toBe('Look: <m365_agent id="T_1"/>');
  });
});

describe("m365AgentOf", () => {
  it("reads the agent back from the line", () => {
    expect(m365AgentOf(withM365Agent("Hi", { id: "T_1", name: "HR Assistant" }, "UTC"))).toEqual({ id: "T_1", name: "HR Assistant" });
    expect(m365AgentOf(withM365Agent("Hi", { id: "T_1" }, "UTC"))).toEqual({ id: "T_1" });
  });

  it("finds none in a message without the line", () => {
    expect(m365AgentOf("Hello")).toBeUndefined();
    expect(m365AgentOf('Look: <m365_agent id="T_1"/>')).toBeUndefined();
  });
});

describe("m365SkillSelection", () => {
  const pin = { mode: "custom", names: ["m365-agent"] };

  it("pins the skill until the agent has pinned it", () => {
    expect(m365SkillSelection(undefined)).toEqual(pin);
    expect(m365SkillSelection({ mode: "defaults", pins: { "rich-answers": 2 } })).toEqual(pin);
    expect(m365SkillSelection({ mode: "custom", pins: { "m365-agent": 3 } })).toBeUndefined();
  });
});
