import { describe, expect, it } from "vitest";
import { type AgentsRoute, parseAgentsRoute, writeAgentsRoute } from "./agentsRoute";

const parse = (search: string) => parseAgentsRoute(new URLSearchParams(search));

describe("My Agents route", () => {
  it("is not My Agents without ?agents", () => {
    expect(parse("?agent=a1")).toBeNull();
    expect(parse("")).toBeNull();
  });

  it.each<[string, AgentsRoute]>([
    ["agents", { source: "all" }],
    ["agents=ours", { source: "ours" }],
    ["agents=m365", { source: "m365" }],
  ])("reads and writes ?%s", (search, route) => {
    expect(parse(`?${search}`)).toEqual(route);
    expect(writeAgentsRoute(route)).toBe(search);
  });

  it("shows every agent for an unknown source", () => {
    expect(parse("?agents=")).toEqual({ source: "all" });
    expect(parse("?agents=nonsense")).toEqual({ source: "all" });
  });
});
