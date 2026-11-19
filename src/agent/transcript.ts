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

/**
 * A rejected approval comes back as an error tool message ("User rejected the tool
 * call ..."). Only the start is checked: results can be megabytes long.
 */
export function isDeclinedResult(text: string | undefined): boolean {
  return !!text && /reject|declin|did not approve/i.test(text.slice(0, 400));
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

/**
 * What the previous build produced, so the next one can reuse it. While a reply
 * streams, the messages array changes many times a second but only its last
 * message really changes: reusing the rest keeps tool results from being parsed
 * again and lets memoised components skip re-rendering.
 */
export interface TranscriptCache {
  results: Map<string, { text: string; value: unknown; note?: string }>;
  calls: Map<string, ToolCallView>;
  items: Map<string, TranscriptItem>;
}

export const createTranscriptCache = (): TranscriptCache => ({ results: new Map(), calls: new Map(), items: new Map() });

const argsTextCache = new WeakMap<object, string>();

function argsTextOf(args: unknown): string {
  if (!args || typeof args !== "object") return JSON.stringify(args ?? {});
  let text = argsTextCache.get(args);
  if (text === undefined) {
    text = JSON.stringify(args);
    argsTextCache.set(args, text);
  }
  return text;
}

function sameCall(a: ToolCallView, b: ToolCallView): boolean {
  return (
    a.name === b.name &&
    a.argsText === b.argsText &&
    a.status === b.status &&
    a.resultText === b.resultText &&
    a.resultNote === b.resultNote &&
    a.error === b.error &&
    a.declined === b.declined
  );
}

function sameItem(a: TranscriptItem, b: TranscriptItem): boolean {
  if (a.kind !== b.kind || a.text !== b.text) return false;
  if (a.kind === "user" || b.kind === "user") return true;
  return a.toolCalls.length === b.toolCalls.length && a.toolCalls.every((call, i) => call === b.toolCalls[i]);
}

/** Turns LangGraph messages into render items: tool results are folded into their calls. */
export function buildTranscript(
  messages: readonly Message[],
  ctx: TranscriptContext,
  cache: TranscriptCache = createTranscriptCache(),
): TranscriptItem[] {
  const results = new Map<string, ToolMessage>();
  for (const m of messages) if (m.type === "tool") results.set(m.tool_call_id, m);
  const interruptByCall = new Map(ctx.interrupts.filter((i) => i.toolCallId).map((i) => [i.toolCallId!, i]));
  const next: TranscriptCache = createTranscriptCache();

  const parsedResult = (callId: string, text: string) => {
    const cached = cache.results.get(callId);
    const parsed = cached && cached.text === text ? cached : { text, ...parseToolResult(text) };
    next.results.set(callId, parsed);
    return parsed;
  };

  const reuse = <T extends TranscriptItem>(item: T): T => {
    const prev = cache.items.get(item.id);
    const kept = prev && sameItem(prev, item) ? (prev as T) : item;
    next.items.set(item.id, kept);
    return kept;
  };

  const items: TranscriptItem[] = [];
  messages.forEach((m, index) => {
    const id = m.id ?? `message-${index}`;
    if (m.type === "human") {
      items.push(reuse({ kind: "user", id, text: textOf(m.content) }));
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
      const parsed = resultText !== undefined ? parsedResult(callId, resultText) : undefined;
      const view: ToolCallView = {
        id: callId,
        name: tc.name,
        argsText: argsTextOf(tc.args),
        args: tc.args && typeof tc.args === "object" ? (tc.args as Record<string, unknown>) : undefined,
        status,
        resultText,
        result: parsed?.value,
        resultNote: parsed?.note,
        error: result?.status === "error" ? "error" : undefined,
        declined: status === "error" && isDeclinedResult(resultText),
      };
      const prev = cache.calls.get(callId);
      const kept = prev && sameCall(prev, view) ? prev : view;
      next.calls.set(callId, kept);
      return kept;
    });
    const text = textOf(m.content);
    if (text || toolCalls.length) items.push(reuse({ kind: "assistant", id, text, toolCalls }));
  });

  // Keep only what this build used, so the cache does not grow with old messages.
  cache.results = next.results;
  cache.calls = next.calls;
  cache.items = next.items;
  return items;
}
