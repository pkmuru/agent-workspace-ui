import type { Message } from "@langchain/langgraph-sdk";
import { describe, expect, it, vi } from "vitest";
import type { PendingInterrupt } from "@/lib/agent-server/agentTypes";
import { textOf } from "@/lib/agent-server/messages";
import { buildTranscript, createTranscriptCache, groupTurns, isDeclinedResult, lastTurnId, openToolCalls, parseToolResult, reasoningOf } from "./transcript";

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

  it("keeps a user message's references, and drops a malformed list", () => {
    const jane = { kind: "person", id: "u123", displayName: "Jane Smith", email: "jane.smith@example.com" };
    const msgs: Message[] = [
      { id: "h1", type: "human", content: "Email Jane Smith", additional_kwargs: { references: [jane] } },
      { id: "h2", type: "human", content: "plain", additional_kwargs: { references: [jane, { kind: "person" }] } },
    ];
    const items = buildTranscript(msgs, { running: false, interrupts: [] });
    expect(items[0]).toEqual({ kind: "user", id: "h1", text: "Email Jane Smith", references: [jane] });
    expect(items[1]).toEqual({ kind: "user", id: "h2", text: "plain" });
  });

  it("hides the line that names a Microsoft 365 agent", () => {
    const msgs: Message[] = [{ id: "h1", type: "human", content: '<m365_agent id="T_1" time_zone="UTC"/>\n\nWhat is our leave policy?' }];
    expect(buildTranscript(msgs, { running: false, interrupts: [] })[0]).toEqual({ kind: "user", id: "h1", text: "What is our leave policy?", m365Agent: { id: "T_1" } });
  });

  it("keeps whom a message went to", () => {
    const msgs: Message[] = [{ id: "h1", type: "human", content: '<m365_agent id="T_1" name="HR Assistant" time_zone="UTC"/>\n\nHi' }];
    expect(buildTranscript(msgs, { running: false, interrupts: [] })[0]).toMatchObject({ text: "Hi", m365Agent: { id: "T_1", name: "HR Assistant" } });
  });

  it("keeps a tool message's artifact on its call, also when it arrives after the result", () => {
    const artifact = { ui: { type: "table", rows: [] } };
    const before: Message[] = [messages[0], messages[1], messages[2]];
    const after: Message[] = [messages[0], messages[1], { ...messages[2], artifact } as Message];
    const cache = createTranscriptCache();
    const callOf = (msgs: Message[]) => {
      const item = buildTranscript(msgs, { running: false, interrupts: [] }, cache)[1];
      return item.kind === "assistant" ? item.toolCalls[0] : undefined;
    };
    expect(callOf(before)).not.toHaveProperty("artifact");
    const withArtifact = callOf(after);
    expect(withArtifact?.artifact).toBe(artifact);
    expect(callOf(after)).toBe(withArtifact);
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

describe("reasoning", () => {
  it("reads each provider's reasoning parts and keeps them out of the text", () => {
    const content = [
      { type: "reasoning", reasoning: "Standard block." },
      { type: "thinking", thinking: "Anthropic block." },
      { type: "reasoning", summary: [{ type: "summary_text", text: "OpenAI" }, { type: "summary_text", text: "summary." }] },
      { type: "text", text: "Answer" },
    ];
    expect(reasoningOf(content)).toBe("Standard block.\n\nAnthropic block.\n\nOpenAI\n\nsummary.");
    expect(textOf(content)).toBe("Answer");
  });

  it("falls back to additional_kwargs.reasoning_content and is empty without reasoning", () => {
    expect(reasoningOf("Answer", { reasoning_content: "Provider field." })).toBe("Provider field.");
    expect(reasoningOf("Answer")).toBe("");
    expect(reasoningOf([{ type: "text", text: "Answer" }])).toBe("");
  });

  it("keeps an assistant message that has only reasoning", () => {
    const msgs: Message[] = [
      { id: "h", type: "human", content: "think" },
      // The SDK's message type does not model reasoning parts; providers send them anyway.
      { id: "a", type: "ai", content: [{ type: "reasoning", reasoning: "Hmm." }] } as unknown as Message,
    ];
    const items = buildTranscript(msgs, { running: true, interrupts: [] });
    expect(items[1]).toMatchObject({ kind: "assistant", text: "", reasoning: "Hmm." });
  });
});

describe("groupTurns", () => {
  const msgs: Message[] = [
    { id: "h1", type: "human", content: "mail?" },
    { id: "a1", type: "ai", content: [{ type: "reasoning", reasoning: "Check inbox." }], tool_calls: [call("c1", "get_recent_emails")] } as unknown as Message,
    { id: "t1", type: "tool", tool_call_id: "c1", content: '{"emails":[]}', status: "success" },
    { id: "a2", type: "ai", content: "", tool_calls: [call("c2", "get_email"), call("c3", "get_email")] },
    { id: "a3", type: "ai", content: "Nothing new." },
    { id: "h2", type: "human", content: "thanks" },
    { id: "a4", type: "ai", content: "You're welcome." },
  ];
  const ctx = { running: false, interrupts: [] };

  it("starts a turn at each user message, with the steps in order", () => {
    const turns = groupTurns(buildTranscript(msgs, ctx));
    expect(turns.map((t) => [t.id, t.user?.text, t.assistant.map((a) => a.id)])).toEqual([
      ["h1", "mail?", ["a1", "a2", "a3"]],
      ["h2", "thanks", ["a4"]],
    ]);
    expect(turns[0].steps.map((s) => (s.kind === "tool" ? s.call.id : s.text))).toEqual(["Check inbox.", "c1", "c2", "c3"]);
    expect(turns[1].steps).toEqual([]);
  });

  it("puts assistant messages before the first user message in their own turn", () => {
    const turns = groupTurns(buildTranscript([{ id: "a0", type: "ai", content: "Hello!" }, ...msgs.slice(0, 1)], ctx));
    expect(turns.map((t) => [t.id, t.user?.id])).toEqual([["a0", undefined], ["h1", "h1"]]);
  });

  it("reuses unchanged turns and step lists while a reply streams", () => {
    const cache = createTranscriptCache();
    const streaming = { running: true, interrupts: [] };
    const first = groupTurns(buildTranscript([...msgs, { id: "a5", type: "ai", content: "Any" }], streaming, cache));
    const second = groupTurns(buildTranscript([...msgs, { id: "a5", type: "ai", content: "Anything else" }], streaming, cache), first);
    expect(second[0]).toBe(first[0]);
    expect(second[1]).not.toBe(first[1]);
    expect(second[1].steps).toBe(first[1].steps);
  });

  it("names the turn a run belongs to", () => {
    const items = buildTranscript(msgs, ctx);
    expect(lastTurnId(items)).toBe("h2");
    expect(lastTurnId(items.slice(0, 2))).toBe("h1");
    expect(lastTurnId([])).toBeUndefined();
  });
});
