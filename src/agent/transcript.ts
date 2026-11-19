import type { Message } from "@langchain/langgraph-sdk";
import type { OpenToolCall } from "./interrupts";
import type { PendingInterrupt, ToolCallStatus, ToolCallView, TranscriptItem } from "./types";

type ToolMessage = Extract<Message, { type: "tool" }>;
type AIMessage = Extract<Message, { type: "ai" }>;

export function textOf(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (part && typeof part === "object" && "text" in part && part.type !== "reasoning" ? String(part.text) : ""))
      .join("");
  }
  return "";
}

export function parseJson(text: string | undefined): unknown {
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Marker LangChain's HumanInTheLoopMiddleware puts between its edit notice and the tool output. */
const TOOL_RESPONSE_MARKER = "\n\nTool response:\n";

/**
 * Tool results are JSON by contract, but middleware may prefix them with a note
 * (HITL adds one when the reviewer edited the call). Split the note off.
 */
export function parseToolResult(text: string | undefined): { value: unknown; note?: string } {
  const direct = parseJson(text);
  if (direct !== undefined || !text) return { value: direct };
  const at = text.lastIndexOf(TOOL_RESPONSE_MARKER);
  if (at < 0) return { value: undefined };
  const value = parseJson(text.slice(at + TOOL_RESPONSE_MARKER.length));
  return value === undefined ? { value: undefined } : { value, note: text.slice(0, at).trim() };
}

function isAI(m: Message): m is AIMessage {
  return m.type === "ai";
}

/** Tool calls that have no result message yet. */
export function openToolCalls(messages: readonly Message[]): OpenToolCall[] {
  const answered = new Set(messages.filter((m): m is ToolMessage => m.type === "tool").map((m) => m.tool_call_id));
  return messages.filter(isAI).flatMap((m) =>
    (m.tool_calls ?? []).filter((tc) => tc.id && !answered.has(tc.id)).map((tc) => ({ id: tc.id!, name: tc.name })),
  );
}

export interface TranscriptContext {
  running: boolean;
  interrupts: readonly PendingInterrupt[];
}

/** Turns LangGraph messages into render items: tool results are folded into their calls. */
export function buildTranscript(messages: readonly Message[], ctx: TranscriptContext): TranscriptItem[] {
  const results = new Map<string, ToolMessage>();
  for (const m of messages) if (m.type === "tool") results.set(m.tool_call_id, m);
  const interruptByCall = new Map(ctx.interrupts.filter((i) => i.toolCallId).map((i) => [i.toolCallId!, i]));

  const items: TranscriptItem[] = [];
  messages.forEach((m, index) => {
    const id = m.id ?? `message-${index}`;
    if (m.type === "human") {
      items.push({ kind: "user", id, text: textOf(m.content) });
      return;
    }
    if (!isAI(m)) return;
    const toolCalls = (m.tool_calls ?? []).map((tc, callIndex): ToolCallView => {
      const callId = tc.id ?? `${id}-call-${callIndex}`;
      const result = results.get(callId);
      const resultText = result ? textOf(result.content) : undefined;
      const interrupt = interruptByCall.get(callId);
      let status: ToolCallStatus;
      if (result) status = result.status === "error" ? "error" : "complete";
      else if (interrupt?.kind === "input") status = "awaiting_input";
      else if (interrupt) status = "awaiting_approval";
      else if (ctx.running) status = "running";
      else status = "incomplete";
      const parsed = parseToolResult(resultText);
      const args = tc.args && typeof tc.args === "object" ? (tc.args as Record<string, unknown>) : undefined;
      return {
        id: callId,
        name: tc.name,
        argsText: JSON.stringify(tc.args ?? {}),
        args,
        status,
        resultText,
        result: parsed.value,
        resultNote: parsed.note,
        error: result?.status === "error" ? "error" : undefined,
      };
    });
    const text = textOf(m.content);
    if (text || toolCalls.length) items.push({ kind: "assistant", id, text, toolCalls });
  });
  return items;
}
