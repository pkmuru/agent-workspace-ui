export type ToolCallStatus =
  /** Run is active and the call has no result yet. */
  | "running"
  /** A tool waiting for the user (e.g. the people picker); the run is paused. */
  | "awaiting_input"
  /** The agent paused for approval of this call (e.g. send email). */
  | "awaiting_approval"
  | "complete"
  /** The tool message carries an error (tool failure or a rejected approval). */
  | "error"
  /** Run ended without a result and nothing is pending (stopped or failed run). */
  | "incomplete";

export interface ToolCallView {
  id: string;
  name: string;
  argsText: string;
  /** Parsed arguments (partial while they stream). */
  args: Record<string, unknown> | undefined;
  status: ToolCallStatus;
  resultText?: string;
  /** Parsed JSON result when the result is JSON, otherwise undefined. */
  result?: unknown;
  /** What the tool returned beside its result, for the UI only: the model does not read it (LangChain's tool artifact). */
  artifact?: unknown;
  /** Text the agent framework put before the JSON result (e.g. the HITL "reviewer edited" notice). */
  resultNote?: string;
  error?: string;
  /** The user rejected the call at the approval step (an error result, shown as "Declined"). */
  declined: boolean;
}

/**
 * Something the user pointed at in a message ("/" menu, e.g. a person), kept in the message's
 * `additional_kwargs.references`. The model reads the message text; an agent may read these.
 */
export interface MessageReference {
  kind: string;
  id: string;
  displayName: string;
  email?: string;
}

export interface UserItem {
  kind: "user";
  id: string;
  text: string;
  /** What the message pointed at, if anything. */
  references?: MessageReference[];
  /** The Microsoft 365 agent the message went to (its id, and its name when known), if any. */
  m365Agent?: { id: string; name?: string };
}

export interface AssistantItem {
  kind: "assistant";
  id: string;
  text: string;
  /** Model reasoning sent with the message ("" when the model sends none). */
  reasoning: string;
  toolCalls: ToolCallView[];
}

export type TranscriptItem = UserItem | AssistantItem;

/** One entry of a turn's "Reasoning and tool calls" group. */
export type ActivityStep =
  | { kind: "reasoning"; id: string; text: string }
  | { kind: "tool"; id: string; call: ToolCallView };

/** A user message and the assistant messages that answer it. */
export interface Turn {
  /** The user message id, or the first assistant message id when no user message starts the turn. */
  id: string;
  user?: UserItem;
  assistant: AssistantItem[];
  /** Reasoning and tool calls of all assistant messages, in order. */
  steps: ActivityStep[];
}

/**
 * A LangGraph `interrupt()` the user has to answer, classified by its payload:
 * - approval: HumanInTheLoopMiddleware ({type: "tool_approval"} or batched {action_requests})
 * - input:    a tool asking the user ({type: "user_input", name, args}, see agent-workspace-agents: app/tools.py)
 * - other:    anything else; answered through the generic card
 */
export interface PendingInterrupt {
  id: string;
  kind: "approval" | "input" | "other";
  /** The value passed to `interrupt()`. */
  value: unknown;
  /** The tool call the interrupt belongs to, when known. */
  toolCallId?: string;
  toolName?: string;
}

export type InterruptResponse =
  | { status: "resolved"; payload?: unknown }
  | { status: "cancelled" };

export interface ChatError {
  message: string;
  status?: number;
}
