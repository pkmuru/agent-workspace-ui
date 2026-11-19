import type { Client, Message } from "@langchain/langgraph-sdk";
import { useStream } from "@langchain/langgraph-sdk/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { normalizeInterrupts, resumeValue } from "./interrupts";
import { buildTranscript, openToolCalls } from "./transcript";
import type { ChatError, InterruptResponse, PendingInterrupt, TranscriptItem } from "./types";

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

type Submit = () => Promise<void>;

/**
 * One conversation with one assistant over the LangGraph Agent Server API.
 * `useStream` does the protocol work (streaming, thread state, interrupts);
 * this hook shapes it for the UI and owns the answer/resume rules.
 */
export function useAgentChat({ client, assistantId, threadId, onThreadId }: UseAgentChatOptions): AgentChat {
  const stream = useStream<AgentState>({
    client,
    assistantId,
    threadId,
    onThreadId,
    // Current state only (no checkpoint history): enough to render and resume.
    fetchStateHistory: false,
  });

  const [interruptAnswers, setInterruptAnswers] = useState<Record<string, InterruptResponse>>({});
  const lastSubmit = useRef<Submit | undefined>(undefined);

  const messages = stream.messages;
  const running = stream.isLoading;

  const interrupts = useMemo(
    () => normalizeInterrupts(stream.interrupts ?? [], openToolCalls(messages)),
    [stream.interrupts, messages],
  );

  // A new pause (or none) starts a fresh set of answers.
  const interruptKey = interrupts.map((i) => i.id).join("|");
  useEffect(() => setInterruptAnswers({}), [interruptKey]);

  const run = useCallback(async (submit: Submit) => {
    lastSubmit.current = submit;
    await submit();
  }, []);

  const send = useCallback(
    async (text: string) => {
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
    [running, interrupts.length, threadId, run, stream],
  );

  const answerInterrupt = useCallback(
    async (id: string, response: InterruptResponse) => {
      if (running) return;
      const answers = { ...interruptAnswers, [id]: response };
      setInterruptAnswers(answers);
      if (!interrupts.every((i) => answers[i.id])) return;
      const resume = resumeValue(interrupts, answers);
      await run(() => stream.submit(null, { command: { resume } }));
    },
    [running, interruptAnswers, interrupts, run, stream],
  );

  const respondToTool = useCallback(
    async (toolCallId: string, result: unknown) => {
      const interrupt = interrupts.find((i) => i.kind === "input" && i.toolCallId === toolCallId);
      if (interrupt) await answerInterrupt(interrupt.id, { status: "resolved", payload: result });
    },
    [interrupts, answerInterrupt],
  );

  const retry = useCallback(async () => {
    if (lastSubmit.current) await lastSubmit.current();
  }, []);

  const stop = useCallback(() => void stream.stop(), [stream]);

  const transcript = useMemo(() => buildTranscript(messages, { running, interrupts }), [messages, running, interrupts]);

  const error = stream.error && !isAbort(stream.error) ? toChatError(stream.error) : undefined;

  return {
    transcript,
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
