import type { Client } from "@langchain/langgraph-sdk";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAgentChat } from "./useAgentChat";

// The SDK's hook is replaced by a stub that records what is submitted.
const stream = vi.hoisted(() => ({
  submit: vi.fn(async (_input: unknown, _options?: unknown) => {}),
  values: { messages: [] } as Record<string, unknown>,
}));
vi.mock("@langchain/langgraph-sdk/react", () => ({
  useStream: () => ({
    messages: [],
    values: stream.values,
    isLoading: false,
    isThreadLoading: false,
    interrupts: [],
    error: undefined,
    submit: stream.submit,
    stop: vi.fn(),
  }),
}));

type Options = {
  optimisticValues: (prev: Record<string, unknown>) => Record<string, unknown>;
  metadata?: Record<string, unknown>;
  onDisconnect?: string;
};
const chat = (threadId: string | null = "t1") =>
  renderHook(() => useAgentChat({ client: {} as Client, assistantId: "a1", threadId, onThreadId: () => {} }));
const jane = { kind: "person", id: "u123", displayName: "Jane Smith", email: "jane.smith@example.com" };

beforeEach(() => {
  stream.submit.mockClear();
  stream.values = { messages: [] };
});

describe("useAgentChat.send", () => {
  it("puts references in the message and skill_selection in the input, optimistic values too", async () => {
    const { result } = chat();
    const selection = { mode: "custom" as const, names: ["contacts", "client-insights"] };
    await act(() => result.current.send("Email Jane Smith the Q3 summary", { references: [jane], skillSelection: selection }));

    const [input, options] = stream.submit.mock.calls[0] as [Record<string, unknown>, Options];
    const message = { id: expect.any(String), type: "human", content: "Email Jane Smith the Q3 summary", additional_kwargs: { references: [jane] } };
    expect(input).toEqual({ messages: [message], skill_selection: selection });
    expect(options.optimisticValues({ messages: [] })).toEqual({ messages: [message], skill_selection: selection });
  });

  it("sends a plain message without them", async () => {
    const { result } = chat();
    await act(() => result.current.send("Hello", { references: [] }));
    const [input, options] = stream.submit.mock.calls[0] as [Record<string, unknown>, Options];
    expect(input).toEqual({ messages: [{ id: expect.any(String), type: "human", content: "Hello" }] });
    expect(options.optimisticValues({ messages: [] })).not.toHaveProperty("skill_selection");
  });

  it("relays to a Microsoft 365 agent: its line first in the message, the new thread's metadata, not cancelled on disconnect", async () => {
    const { result } = chat(null);
    const pin = { mode: "custom" as const, names: ["m365-agent"] };
    const hr = { id: "T_1", name: "HR Assistant" };
    await act(() => result.current.send("What is our leave policy?", { m365Agent: hr, m365Chat: hr, skillSelection: pin }));
    const [input, options] = stream.submit.mock.calls[0] as [{ messages: { content: string }[] }, Options];
    expect(input.messages[0].content).toMatch(/^<m365_agent id="T_1" name="HR Assistant" time_zone="[^"]+"\/>\n\nWhat is our leave policy\?$/);
    expect(input).toEqual({ messages: [expect.any(Object)], skill_selection: pin });
    expect(options.metadata).toEqual({ title: "What is our leave policy?", m365_agent_id: "T_1", m365_agent_name: "HR Assistant" });
    expect(options.onDisconnect).toBe("continue");
  });

  it("sends no name for a Microsoft 365 agent until it is known", async () => {
    const { result } = chat(null);
    await act(() => result.current.send("Hi", { m365Agent: { id: "T_1" }, m365Chat: { id: "T_1" } }));
    const [input, options] = stream.submit.mock.calls[0] as [{ messages: { content: string }[] }, Options];
    expect(input.messages[0].content).toMatch(/^<m365_agent id="T_1" time_zone="[^"]+"\/>\n\nHi$/);
    expect(JSON.parse(JSON.stringify(options.metadata))).toEqual({ title: "Hi", m365_agent_id: "T_1" });
  });

  it("sends one message to a Microsoft 365 agent (\"@\") without making the chat its", async () => {
    const { result } = chat(null);
    await act(() => result.current.send("Who approves leave?", { m365Agent: { id: "T_2", name: "Policy Bot" }, references: [jane] }));
    const [input, options] = stream.submit.mock.calls[0] as [{ messages: { content: string; additional_kwargs?: unknown }[] }, Options];
    expect(input.messages[0].content).toMatch(/^<m365_agent id="T_2" name="Policy Bot" time_zone="[^"]+"\/>\n\nWho approves leave\?$/);
    expect(input.messages[0].additional_kwargs).toEqual({ references: [jane] });
    expect(options.metadata).toEqual({ title: "Who approves leave?" });
    expect(options.onDisconnect).toBe("continue");
  });

  it("leaves other chats as they were", async () => {
    const { result } = chat(null);
    await act(() => result.current.send("Hello"));
    const [input, options] = stream.submit.mock.calls[0] as [Record<string, unknown>, Options];
    expect(input).toEqual({ messages: [{ id: expect.any(String), type: "human", content: "Hello" }] });
    expect(options.metadata).toEqual({ title: "Hello" });
    expect(options).not.toHaveProperty("onDisconnect");
  });

  it("retries with the same message and selection", async () => {
    const { result } = chat();
    await act(() => result.current.send("Hi", { skillSelection: { mode: "none" } }));
    await act(() => result.current.retry());
    expect(stream.submit).toHaveBeenCalledTimes(2);
    expect(stream.submit.mock.calls[1][0]).toEqual(stream.submit.mock.calls[0][0]);
  });
});

describe("useAgentChat.skills", () => {
  it("reads the streamed skill state, or none", () => {
    expect(chat().result.current.skills).toBeUndefined();
    stream.values = { messages: [], skill_mode: "custom", skill_pins: { contacts: 3 }, skill_status: { anything: true } };
    expect(chat().result.current.skills).toEqual({ mode: "custom", pins: { contacts: 3 } });
  });
});
