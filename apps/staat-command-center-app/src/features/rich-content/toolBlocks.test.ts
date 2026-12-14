import { describe, expect, it } from "vitest";
import type { ToolCallView } from "@/lib/agent-server/agentTypes";
import { blocksOf } from "./toolBlocks";

const table = { type: "table", rows: [{ desk: "FX" }] };
const diagram = { type: "diagram", code: "flowchart LR" };

const call = (over: Partial<ToolCallView>): ToolCallView => ({
  id: "c1",
  name: "run_report",
  argsText: "{}",
  args: {},
  status: "complete",
  declined: false,
  ...over,
});

describe("blocksOf", () => {
  it("reads the blocks under `ui` of the artifact, before those of the result", () => {
    expect(blocksOf(call({ artifact: { ui: [table] }, result: { ui: diagram } }))).toEqual([table]);
  });

  it("reads the blocks under `ui` of the JSON result when there is no artifact", () => {
    expect(blocksOf(call({ result: { rows: 1, ui: diagram } }))).toEqual([diagram]);
  });

  it("is null without blocks, with only invalid ones, and for a call that is not complete", () => {
    expect(blocksOf(call({ result: { emails: [] } }))).toBeNull();
    expect(blocksOf(call({ result: { ui: "dark" } }))).toBeNull();
    expect(blocksOf(call({ artifact: [table] }))).toBeNull();
    expect(blocksOf(call({ status: "running", artifact: { ui: table } }))).toBeNull();
  });

  it("checks a call once: the same call gives the same list", () => {
    const one = call({ artifact: { ui: table } });
    expect(blocksOf(one)).toBe(blocksOf(one));
  });
});
