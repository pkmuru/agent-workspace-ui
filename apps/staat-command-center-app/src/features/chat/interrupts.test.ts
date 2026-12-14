import { describe, expect, it } from "vitest";
import { normalizeInterrupts, resumeValue } from "./interrupts";

describe("normalizeInterrupts", () => {
  it("classifies user_input, per-call approvals, batched approvals and other pauses", () => {
    const result = normalizeInterrupts(
      [
        { id: "a", value: { type: "user_input", tool_call_id: "c1", name: "select_person", args: { query: "Anna" } } },
        { id: "b", value: { type: "tool_approval", tool_call_id: "c2", name: "send_email", args: {} } },
        { id: "c", value: { action_requests: [{ name: "send_email", args: {} }], review_configs: [] } },
        { id: "d", value: "Continue?" },
        { id: "e" }, // breakpoint: nothing to answer
      ],
      [
        { id: "c2", name: "send_email" },
        { id: "c3", name: "send_email" },
      ],
    );
    expect(result).toEqual([
      expect.objectContaining({ id: "a", kind: "input", toolCallId: "c1", toolName: "select_person" }),
      expect.objectContaining({ id: "b", kind: "approval", toolCallId: "c2", toolName: "send_email" }),
      // Batched HITL carries no call id: attached to the latest open call with the same name.
      expect.objectContaining({ id: "c", kind: "approval", toolCallId: "c3", toolName: "send_email" }),
      { id: "d", kind: "other", value: "Continue?" },
    ]);
  });
});

describe("resumeValue", () => {
  const one = [{ id: "a", kind: "approval" as const, value: {} }];
  const two = [...one, { id: "b", kind: "input" as const, value: {} }];

  it("sends the plain answer for a single interrupt", () => {
    expect(resumeValue(one, { a: { status: "resolved", payload: { type: "approve" } } })).toEqual({ type: "approve" });
  });

  it("keys answers by interrupt id when several are pending", () => {
    expect(
      resumeValue(two, { a: { status: "resolved", payload: { type: "approve" } }, b: { status: "cancelled" } }),
    ).toEqual({ a: { type: "approve" }, b: { cancelled: true } });
  });
});
