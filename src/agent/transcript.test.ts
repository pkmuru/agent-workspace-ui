import type { Message } from "@langchain/langgraph-sdk";
import { describe, expect, it, vi } from "vitest";
import { buildTranscript, createTranscriptCache, isDeclinedResult, openToolCalls, parseToolResult } from "./transcript";
import type { PendingInterrupt } from "./types";

const call = (id: string, name: string, args: Record<string, unknown> = {}) => ({ id, name, args, type: "tool_call" as const });

const messages: Message[] = [
  { id: "h1", type: "human", content: "hi" },
  { id: "a1", type: "ai", content: "", tool_calls: [call("c1", "get_recent_emails", { limit: 3 })] },
  { id: "t1", type: "tool", tool_call_id: "c1", content: '{"emails":[]}', status: "success" },
  { id: "a2", type: "ai", content: [{ type: "text", text: "Pick " }, { type: "text", text: "one" }], tool_calls: [call("c2", "select_person", { query: "An" })] },
];

const inputInterrupt: PendingInterrupt = { id: "i1", kind: "input", value: {}, toolCallId: "c2", toolName: "select_person" };

describe("buildTranscript", () => {
  it("folds tool results into their calls and parses JSON", () => {
    const items = buildTranscript(messages, { running: false, interrupts: [] });
    expect(items.map((i) => i.kind)).toEqual(["user", "assistant", "assistant"]);
    const first = items[1].kind === "assistant" ? items[1].toolCalls[0] : undefined;
    expect(first).toMatchObject({ status: "complete", args: { limit: 3 }, result: { emails: [] } });
  });

  it("joins text content blocks", () => {
    const items = buildTranscript(messages, { running: false, interrupts: [] });
    expect(items[2].kind === "assistant" && items[2].text).toBe("Pick one");
  });

  it("marks a call the agent paused on for input", () => {
    const items = buildTranscript(messages, { running: false, interrupts: [inputInterrupt] });
    const picker = items[2].kind === "assistant" ? items[2].toolCalls[0] : undefined;
    expect(picker).toMatchObject({ status: "awaiting_input", args: { query: "An" } });
  });

  it("uses approvals, errors, running and stopped runs for status", () => {
    const msgs: Message[] = [
      { id: "h1", type: "human", content: "go" },
      { id: "a1", type: "ai", content: "", tool_calls: [call("x", "send_email"), call("y", "get_email"), call("z", "get_email")] },
      { id: "t1", type: "tool", tool_call_id: "y", content: "boom", status: "error" },
    ];
    const approval: PendingInterrupt = { id: "i2", kind: "approval", value: {}, toolCallId: "x" };
    const idle = buildTranscript(msgs, { running: false, interrupts: [approval] });
    expect(idle[1].kind === "assistant" && idle[1].toolCalls.map((c) => c.status)).toEqual(["awaiting_approval", "error", "incomplete"]);
    const busy = buildTranscript(msgs, { running: true, interrupts: [] });
    expect(busy[1].kind === "assistant" && busy[1].toolCalls.map((c) => c.status)).toEqual(["running", "error", "running"]);
  });

  it("skips system and empty assistant messages", () => {
    const msgs: Message[] = [
      { id: "s", type: "system", content: "rules" },
      { id: "a", type: "ai", content: "" },
      { id: "h", type: "human", content: "hey" },
    ];
    expect(buildTranscript(msgs, { running: false, interrupts: [] }).map((i) => i.id)).toEqual(["h"]);
  });
});

describe("buildTranscript while a reply streams", () => {
  const big = JSON.stringify({ content: "x".repeat(100_000) });
  const base: Message[] = [
    { id: "h1", type: "human", content: "read it" },
    { id: "a1", type: "ai", content: "", tool_calls: [call("c1", "fetch_document", { id: "d1" })] },
    { id: "t1", type: "tool", tool_call_id: "c1", content: big, status: "success" },
  ];
  const withReply = (text: string): Message[] => [...base, { id: "a2", type: "ai", content: text }];

  it("keeps unchanged items and tool calls as the same objects", () => {
    const cache = createTranscriptCache();
    const ctx = { running: true, interrupts: [] };
    const first = buildTranscript(withReply("Here"), ctx, cache);
    const second = buildTranscript(withReply("Here is"), ctx, cache);
    expect(second[0]).toBe(first[0]);
    expect(second[1]).toBe(first[1]);
    expect(second[2]).not.toBe(first[2]);
    expect(second[2].text).toBe("Here is");
  });

  it("parses a tool result once, even when the server sends fresh message objects", () => {
    const cache = createTranscriptCache();
    const ctx = { running: true, interrupts: [] };
    const parse = vi.spyOn(JSON, "parse");
    buildTranscript(withReply("a"), ctx, cache);
    // A `values` event: same content, new objects.
    buildTranscript(structuredClone(withReply("ab")), ctx, cache);
    buildTranscript(withReply("abc"), ctx, cache);
    expect(parse.mock.calls.filter(([text]) => text === big)).toHaveLength(1);
    parse.mockRestore();
  });

  it("forgets messages that are gone", () => {
    const cache = createTranscriptCache();
    buildTranscript(withReply("a"), { running: false, interrupts: [] }, cache);
    buildTranscript([base[0]], { running: false, interrupts: [] }, cache);
    expect([...cache.results.keys()]).toEqual([]);
    expect([...cache.items.keys()]).toEqual(["h1"]);
  });
});

describe("isDeclinedResult", () => {
  it("recognises HITL rejections and only reads the start of the text", () => {
    expect(isDeclinedResult("User rejected the tool call for `send_email`")).toBe(true);
    expect(isDeclinedResult("Connection refused")).toBe(false);
    expect(isDeclinedResult(`${"x".repeat(10_000)} rejected`)).toBe(false);
  });
});

describe("openToolCalls", () => {
  it("lists calls without a result", () => {
    expect(openToolCalls(messages)).toEqual([{ id: "c2", name: "select_person" }]);
  });
});

describe("parseToolResult", () => {
  it("parses plain JSON", () => {
    expect(parseToolResult('{"ok":true}')).toEqual({ value: { ok: true } });
  });

  it("splits off the HITL reviewer-edit notice", () => {
    const text =
      "Note: a human reviewer replaced this tool call before it ran. Executed instead: send_email with arguments {}." +
      '\n\nTool response:\n{"status":"sent"}';
    const parsed = parseToolResult(text);
    expect(parsed.value).toEqual({ status: "sent" });
    expect(parsed.note).toMatch(/^Note: a human reviewer replaced/);
  });

  it("returns undefined for plain text", () => {
    expect(parseToolResult("User rejected the tool call")).toEqual({ value: undefined });
  });
});
