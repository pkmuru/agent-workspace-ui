import { describe, expect, it } from "vitest";
import { type AgentInfo, findAssistant } from "./useAssistants";

const agent = (id: string, graphId: string, isDefault: boolean): AgentInfo => ({ id, graphId, name: id, isDefault, color: "gray", suggestions: [] });
const all = [agent("a1", "relay", false), agent("a2", "relay", true), agent("a3", "workspace", true)];

describe("findAssistant", () => {
  it("finds an assistant by its id, else the default one of a graph", () => {
    expect(findAssistant(all, "a1")?.id).toBe("a1");
    expect(findAssistant(all, "relay")?.id).toBe("a2");
    expect(findAssistant(all, "nothing")).toBeUndefined();
  });
});
