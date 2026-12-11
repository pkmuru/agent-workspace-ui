import type { Client, Message } from "@langchain/langgraph-sdk";
import { useStream } from "@langchain/langgraph-sdk/react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import type { ChatError, InterruptResponse, MessageReference, PendingInterrupt, TranscriptItem, Turn } from "@/lib/agent-server/agentTypes";
import { toChatError } from "@/lib/agent-server/errors";
import { normalizeInterrupts, resumeValue } from "./interrupts";
import { type M365AgentRef, withM365Agent } from "./m365Message";
import type { SkillSelection, StreamedSkills } from "./skillSelection";
import { buildTranscript, createTranscriptCache, groupTurns, openToolCalls } from "./transcript";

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

/** Extras that go with a message. */
export interface SendOptions {
  /** What the user pointed at ("/" menu): stored in the message's `additional_kwargs.references`. */
  references?: MessageReference[];
  /** The conversation's new skill selection; only when the user changed it. */
  skillSelection?: SkillSelection;
  /** The Microsoft 365 agent the assistant relays the message to (see m365Message.ts). */
  m365Agent?: M365AgentRef;
  /**
   * The Microsoft 365 agent the whole chat is with, if it is: a new thread's metadata names it, so
   * the sidebar shows it and the chat opens with it again. Not for one message sent with "@".
   */
  m365Chat?: M365AgentRef;
}

/** The skills part of the state an agent with the skills middleware streams back. */
const StreamedSkillsSchema = z.object({
  skill_mode: z.enum(["defaults", "custom", "none"]),
  skill_pins: z.record(z.string(), z.number()).nullish(),
});

/** The streamed skill state, or undefined when the agent sends none. */
function streamedSkills(values: unknown): StreamedSkills | undefined {
  const parsed = StreamedSkillsSchema.safeParse(values);
  return parsed.success ? { mode: parsed.data.skill_mode, pins: parsed.data.skill_pins ?? {} } : undefined;
}

function sameSkills(a: StreamedSkills | undefined, b: StreamedSkills | undefined): boolean {
  return a === b || (!!a && !!b && a.mode === b.mode && JSON.stringify(a.pins) === JSON.stringify(b.pins));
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
  send: (text: string, options?: SendOptions) => Promise<void>;
  /** The conversation's skills as the agent streamed them; undefined when it sends none. */
  skills?: StreamedSkills;
  /** Answer a tool that asked the user for input (e.g. the people picker). */
  respondToTool: (toolCallId: string, result: unknown) => Promise<void>;
  answerInterrupt: (id: string, response: InterruptResponse) => Promise<void>;
  retry: () => Promise<void>;
  stop: () => void;
}

function isAbort(error: unknown): boolean {
  return error instanceof Error && (error.name === "AbortError" || /aborted/i.test(error.message));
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
    async (text: string, options: SendOptions = {}) => {
      const { stream, running, interrupts, threadId } = latest.current;
      const content = text.trim();
      if (!content || running || interrupts.length > 0) return;
      const { references, skillSelection, m365Agent, m365Chat } = options;
      // A stable id lets the server's copy replace the optimistic one (and makes retry idempotent).
      const message = {
        id: newId(),
        type: "human" as const,
        // To a Microsoft 365 agent: a first line names it for the relay's model (the transcript hides it).
        content: m365Agent ? withM365Agent(content, m365Agent, Intl.DateTimeFormat().resolvedOptions().timeZone) : content,
        ...(references?.length ? { additional_kwargs: { references } } : {}),
      };
      // Sent only when it changed: the agent keeps the selection with the conversation.
      const extra = skillSelection ? { skill_selection: skillSelection } : {};
      const isNewThread = !threadId;
      const m365Metadata = m365Chat ? { m365_agent_id: m365Chat.id, m365_agent_name: m365Chat.name } : {};
      await run(() =>
        stream.submit(
          { messages: [message], ...extra },
          {
            optimisticValues: (prev) => ({ ...prev, ...extra, messages: [...(prev.messages ?? []), message] }),
            // Stored on the thread when this message creates it; the sidebar shows it.
            metadata: isNewThread ? { title: content.slice(0, TITLE_LENGTH), ...m365Metadata } : undefined,
            // A Microsoft 365 agent can take minutes: leaving the chat must not cancel its answer.
            ...(m365Agent ? { onDisconnect: "continue" as const } : {}),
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

  // Same content keeps the same object, so the chips do not re-render on every streamed token.
  const lastSkills = useRef<StreamedSkills | undefined>(undefined);
  const skills = useMemo(() => {
    const next = streamedSkills(stream.values);
    if (!sameSkills(lastSkills.current, next)) lastSkills.current = next;
    return lastSkills.current;
  }, [stream.values]);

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
    skills,
    respondToTool,
    answerInterrupt,
    retry,
    stop,
  };
}
