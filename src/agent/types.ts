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
  /** Text the agent framework put before the JSON result (e.g. the HITL "reviewer edited" notice). */
  resultNote?: string;
  error?: string;
  /** The user rejected the call at the approval step (an error result, shown as "Declined"). */
  declined: boolean;
}

export type TranscriptItem =
  | { kind: "user"; id: string; text: string }
  | { kind: "assistant"; id: string; text: string; toolCalls: ToolCallView[] };

/**
 * A LangGraph `interrupt()` the user has to answer, classified by its payload:
 * - approval: HumanInTheLoopMiddleware ({type: "tool_approval"} or batched {action_requests})
 * - input:    a tool asking the user ({type: "user_input", name, args}, see server/app/tools.py)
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
