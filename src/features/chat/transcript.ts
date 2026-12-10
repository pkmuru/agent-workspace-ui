import type { Message } from "@langchain/langgraph-sdk";
import { z } from "zod";
import type { ActivityStep, AssistantItem, MessageReference, PendingInterrupt, ToolCallStatus, ToolCallView, TranscriptItem, Turn, UserItem } from "@/lib/agent-server/agentTypes";
import { isReasoningPart, textOf } from "@/lib/agent-server/messages";
import type { OpenToolCall } from "./interrupts";
import { m365AgentOf, withoutM365Agent } from "./m365Message";

type ToolMessage = Extract<Message, { type: "tool" }>;
type AIMessage = Extract<Message, { type: "ai" }>;

const str = (value: unknown) => (typeof value === "string" ? value : "");

const ReferencesSchema = z.object({
  references: z.array(z.object({ kind: z.string(), id: z.string(), displayName: z.string(), email: z.string().optional() })).min(1),
});

/** The references a user message carries in `additional_kwargs.references` ("/" menu); undefined if none or malformed. */
export function referencesOf(additionalKwargs: unknown): MessageReference[] | undefined {
  const parsed = ReferencesSchema.safeParse(additionalKwargs);
  return parsed.success ? parsed.data.references : undefined;
}

/** Text of one reasoning part, whichever provider shape it has. */
function reasoningPartText(part: Record<string, unknown>): string {
  // LangChain standard blocks: {type: "reasoning", reasoning}; Anthropic: {type: "thinking", thinking}.
  const direct = str(part.reasoning) || str(part.thinking) || str(part.text);
  if (direct) return direct;
  // OpenAI Responses API: {type: "reasoning", summary: [{type: "summary_text", text}]}.
  if (Array.isArray(part.summary)) {
    return part.summary.map((s) => (s && typeof s === "object" ? str((s as { text?: unknown }).text) : "")).join("\n\n");
  }
  return "";
}

/**
 * The model's reasoning in an assistant message: reasoning/thinking content parts, or
 * `additional_kwargs.reasoning_content` (used by some OpenAI-compatible providers).
 * Empty when the model sends none.
 */
export function reasoningOf(content: unknown, additionalKwargs?: Record<string, unknown>): string {
  const fromParts = Array.isArray(content)
    ? content.filter(isReasoningPart).map(reasoningPartText).filter(Boolean).join("\n\n")
    : "";
  return fromParts || str(additionalKwargs?.reasoning_content);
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
    a.declined === b.declined &&
    // An artifact is not compared (it can be megabytes and does not change), only whether it has arrived.
    (a.artifact === undefined) === (b.artifact === undefined)
  );
}

function sameItem(a: TranscriptItem, b: TranscriptItem): boolean {
  if (a.kind !== b.kind || a.text !== b.text) return false;
  if (a.kind === "user" && b.kind === "user") {
    return JSON.stringify(a.references) === JSON.stringify(b.references) && JSON.stringify(a.m365Agent) === JSON.stringify(b.m365Agent);
  }
  if (a.kind === "user" || b.kind === "user") return false;
  return (
    a.reasoning === b.reasoning &&
    a.toolCalls.length === b.toolCalls.length &&
    a.toolCalls.every((call, i) => call === b.toolCalls[i])
  );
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
      const references = referencesOf(m.additional_kwargs);
      const text = textOf(m.content);
      const m365Agent = m365AgentOf(text);
      items.push(reuse({ kind: "user", id, text: withoutM365Agent(text), ...(references ? { references } : {}), ...(m365Agent ? { m365Agent } : {}) }));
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
        ...(result?.artifact !== undefined && result.artifact !== null ? { artifact: result.artifact as unknown } : {}),
        error: result?.status === "error" ? "error" : undefined,
        declined: status === "error" && isDeclinedResult(resultText),
      };
      const prev = cache.calls.get(callId);
      const kept = prev && sameCall(prev, view) ? prev : view;
      next.calls.set(callId, kept);
      return kept;
    });
    const text = textOf(m.content);
    const reasoning = reasoningOf(m.content, m.additional_kwargs);
    if (text || reasoning || toolCalls.length) items.push(reuse({ kind: "assistant", id, text, reasoning, toolCalls }));
  });

  // Keep only what this build used, so the cache does not grow with old messages.
  cache.results = next.results;
  cache.calls = next.calls;
  cache.items = next.items;
  return items;
}

function stepsOf(assistant: readonly AssistantItem[]): ActivityStep[] {
  return assistant.flatMap((item): ActivityStep[] => [
    ...(item.reasoning ? [{ kind: "reasoning" as const, id: `${item.id}-reasoning`, text: item.reasoning }] : []),
    ...item.toolCalls.map((call) => ({ kind: "tool" as const, id: call.id, call })),
  ]);
}

function sameStep(a: ActivityStep, b: ActivityStep): boolean {
  if (a.kind === "tool" && b.kind === "tool") return a.call === b.call;
  if (a.kind === "reasoning" && b.kind === "reasoning") return a.id === b.id && a.text === b.text;
  return false;
}

/**
 * Splits the transcript into turns: a user message and the assistant messages up to
 * the next user message. Turns (and their step lists) from `previous` are reused when
 * nothing in them changed, so while a reply streams only the last turn is new.
 */
export function groupTurns(items: readonly TranscriptItem[], previous: readonly Turn[] = []): Turn[] {
  const drafts: { id: string; user?: UserItem; assistant: AssistantItem[] }[] = [];
  for (const item of items) {
    if (item.kind === "user") drafts.push({ id: item.id, user: item, assistant: [] });
    else if (drafts.length === 0) drafts.push({ id: item.id, assistant: [item] });
    else drafts[drafts.length - 1].assistant.push(item);
  }

  const before = new Map(previous.map((t) => [t.id, t]));
  return drafts.map((draft): Turn => {
    const prev = before.get(draft.id);
    if (
      prev &&
      prev.user === draft.user &&
      prev.assistant.length === draft.assistant.length &&
      prev.assistant.every((a, i) => a === draft.assistant[i])
    ) {
      return prev;
    }
    const steps = stepsOf(draft.assistant);
    const keptSteps = prev && prev.steps.length === steps.length && prev.steps.every((s, i) => sameStep(s, steps[i])) ? prev.steps : steps;
    return { ...draft, steps: keptSteps };
  });
}

/** Id of the turn a new run belongs to (see `groupTurns`). */
export function lastTurnId(items: readonly TranscriptItem[]): string | undefined {
  for (let i = items.length - 1; i >= 0; i--) if (items[i].kind === "user") return items[i].id;
  return items[0]?.id;
}
