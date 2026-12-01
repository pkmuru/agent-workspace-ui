import { describe, expect, it } from "vitest";
import { agentDescription } from "./agentDescription";

// The same cases as the catalog's agentDescription and the MCP server's test.
describe("agentDescription", () => {
  it.each([
    ["Get a thing.", "", "Get a thing."],
    ["Get a thing.", " \n ", "Get a thing."],
    ["Get a thing.", "  Listing things: use things_list instead.\nDeleting a thing.\n", "Get a thing.\n\nDo not use this tool for:\nListing things: use things_list instead.\nDeleting a thing."],
  ])("(%j, %j)", (description, notFor, expected) => {
    expect(agentDescription({ description, not_for: notFor })).toBe(expected);
  });
});
