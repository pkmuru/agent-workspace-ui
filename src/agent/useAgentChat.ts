import type { Client, Message } from "@langchain/langgraph-sdk";
import { useStream } from "@langchain/langgraph-sdk/react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { normalizeInterrupts, resumeValue } from "./interrupts";
import { buildTranscript, createTranscriptCache, groupTurns, openToolCalls } from "./transcript";
import type { ChatError, InterruptResponse, PendingInterrupt, TranscriptItem, Turn } from "./types";

interface AgentState extends Record<string, unknown> {
  messages: Message[];
}

export interface UseAgentChatOptions {
  client: Client;
  assistantId: string;
  /** null until the first message creates the thread. */
  threadId: string | null;
  /** Called once the server has created the thread for a new conversation. */
  onThreadId: (threadId: string) => void;
}

export interface AgentChat {
  transcript: TranscriptItem[];
  /** The transcript grouped into turns (a user message and its answer). */
  turns: Turn[];
  messages: Message[];
  running: boolean;
  /** Loading an existing conversation from the server. */
  loadingThread: boolean;
  error?: ChatError;
  interrupts: PendingInterrupt[];
  /** Answers collected so far; the run resumes once every pending interrupt is answered. */
  interruptAnswers: Record<string, InterruptResponse>;
  /** True while the agent waits for the user; new messages are blocked until it is answered. */
  blockedByInterrupt: boolean;
  send: (text: string) => Promise<void>;
  /** Answer a tool that asked the user for input (e.g. the people picker). */
  respondToTool: (toolCallId: string, result: unknown) => Promise<void>;
  answerInterrupt: (id: string, response: InterruptResponse) => Promise<void>;
  retry: () => Promise<void>;
  stop: () => void;
}

function isAbort(error: unknown): boolean {
  return error instanceof Error && (error.name === "AbortError" || /aborted/i.test(error.message));
}

export function toChatError(error: unknown): ChatError {
  const status = (error as { status?: number } | undefined)?.status;
  if (status === 401) return { status, message: "Your session has expired or you are not authorised. Sign in again." };
  if (status === 403) return { status, message: "You don't have access to this agent or conversation." };
  if (status === 404) return { status, message: "This conversation no longer exists on the server." };
  if (status === 409) return { status, message: "The agent is still busy with this conversation. Try again in a moment." };
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : JSON.stringify(error);
  if (/Failed to fetch|NetworkError|Load failed/i.test(message)) {
    return { status, message: "Can't reach the agent server. Check the connection or its CORS settings." };
  }
  return { status, message: message || "The agent reported an error." };
}

const newId = () => crypto.randomUUID();
const TITLE_LENGTH = 80;

/**
 * Re-render at most this often while a reply streams. The SDK's React hook does not
 * throttle by default, so without this every token is a full render: with long
 * answers that adds up to seconds of blocked main thread.
 */
export const STREAM_THROTTLE_MS = 50;

type Submit = () => Promise<void>;

function sameInterrupts(a: readonly PendingInterrupt[], b: readonly PendingInterrupt[]): boolean {
  return a.length === b.length && a.every((x, i) => x.id === b[i].id && x.kind === b[i].kind && x.toolCallId === b[i].toolCallId);
}

/**
 * One conversation with one assistant over the LangGraph Agent Server API.
 * `useStream` does the protocol work (streaming, thread state, interrupts);
 * this hook shapes it for the UI and owns the answer/resume rules.
 *
 * Rendering contract: the actions it returns never change identity, and unchanged
 * transcript items, tool calls and interrupts keep theirs, so memoised components
 * only re-render for what actually changed (normally the reply being streamed).
 */
export function useAgentChat({ client, assistantId, threadId, onThreadId }: UseAgentChatOptions): AgentChat {
  const stream = useStream<AgentState>({
    client,
    assistantId,
    threadId,
    onThreadId,
    // Current state only (no checkpoint history): enough to render and resume.
    fetchStateHistory: false,
    throttle: STREAM_THROTTLE_MS,
  });

  const [interruptAnswers, setInterruptAnswers] = useState<Record<string, InterruptResponse>>({});
  const lastSubmit = useRef<Submit | undefined>(undefined);
  const transcriptCache = useRef(createTranscriptCache());
  const lastTurns = useRef<Turn[]>([]);
  const lastInterrupts = useRef<PendingInterrupt[]>([]);

  const messages = stream.messages;
  const running = stream.isLoading;

  const interrupts = useMemo(() => {
    const next = normalizeInterrupts(stream.interrupts ?? [], openToolCalls(messages));
    if (sameInterrupts(lastInterrupts.current, next)) return lastInterrupts.current;
    lastInterrupts.current = next;
    return next;
  }, [stream.interrupts, messages]);

  // A new pause (or none) starts a fresh set of answers.
  const interruptKey = interrupts.map((i) => i.id).join("|");
  useEffect(() => setInterruptAnswers({}), [interruptKey]);

  // The latest values, for the stable actions below (updated after each commit).
  const latest = useRef({ stream, running, interrupts, interruptAnswers, threadId });
  useLayoutEffect(() => {
    latest.current = { stream, running, interrupts, interruptAnswers, threadId };
  });

  const run = useCallback(async (submit: Submit) => {
    lastSubmit.current = submit;
    await submit();
  }, []);

  const send = useCallback(
    async (text: string) => {
      const { stream, running, interrupts, threadId } = latest.current;
      const content = text.trim();
      if (!content || running || interrupts.length > 0) return;
      // A stable id lets the server's copy replace the optimistic one (and makes retry idempotent).
      const message = { id: newId(), type: "human" as const, content };
      const isNewThread = !threadId;
      await run(() =>
        stream.submit(
          { messages: [message] },
          {
            optimisticValues: (prev) => ({ ...prev, messages: [...(prev.messages ?? []), message] }),
            // Stored on the thread when this message creates it; the sidebar shows it.
            metadata: isNewThread ? { title: content.slice(0, TITLE_LENGTH) } : undefined,
          },
        ),
      );
    },
    [run],
  );

  const answerInterrupt = useCallback(
    async (id: string, response: InterruptResponse) => {
      const { stream, running, interrupts, interruptAnswers } = latest.current;
      if (running) return;
      const answers = { ...interruptAnswers, [id]: response };
      // Visible to a second answer given before the next render.
      latest.current = { ...latest.current, interruptAnswers: answers };
      setInterruptAnswers(answers);
      if (!interrupts.every((i) => answers[i.id])) return;
      const resume = resumeValue(interrupts, answers);
      await run(() => stream.submit(null, { command: { resume } }));
    },
    [run],
  );

  const respondToTool = useCallback(
    async (toolCallId: string, result: unknown) => {
      const interrupt = latest.current.interrupts.find((i) => i.kind === "input" && i.toolCallId === toolCallId);
      if (interrupt) await answerInterrupt(interrupt.id, { status: "resolved", payload: result });
    },
    [answerInterrupt],
  );

  const retry = useCallback(async () => {
    if (lastSubmit.current) await lastSubmit.current();
  }, []);

  const stop = useCallback(() => void latest.current.stream.stop(), []);

  const transcript = useMemo(
    () => buildTranscript(messages, { running, interrupts }, transcriptCache.current),
    [messages, running, interrupts],
  );

  const turns = useMemo(() => {
    lastTurns.current = groupTurns(transcript, lastTurns.current);
    return lastTurns.current;
  }, [transcript]);

  const error = stream.error && !isAbort(stream.error) ? toChatError(stream.error) : undefined;

  return {
    transcript,
    turns,
    messages,
    running,
    loadingThread: stream.isThreadLoading,
    error,
    interrupts,
    interruptAnswers,
    blockedByInterrupt: interrupts.length > 0,
    send,
    respondToTool,
    answerInterrupt,
    retry,
    stop,
  };
}
