import type { InterruptResponse, PendingInterrupt } from "@/lib/agent-server/agentTypes";

interface RawInterrupt {
  id?: string;
  value?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** A tool call that has no result yet: candidates for interrupts that don't name their call. */
export interface OpenToolCall {
  id: string;
  name: string;
}

/**
 * Turns the SDK's interrupts into what the UI renders. `openCalls` are tool calls
 * without a result, used to attach batched HITL requests (which carry no call id)
 * to their call by tool name.
 */
export function normalizeInterrupts(raw: readonly RawInterrupt[], openCalls: readonly OpenToolCall[]): PendingInterrupt[] {
  const out: PendingInterrupt[] = [];
  raw.forEach((interrupt, index) => {
    // Breakpoints (interrupt_before/after) have no value; nothing for the user to answer.
    if (interrupt.value === undefined) return;
    const id = interrupt.id ?? `interrupt-${index}`;
    const value = interrupt.value;

    if (isRecord(value) && value.type === "user_input" && typeof value.name === "string") {
      out.push({ id, kind: "input", value, toolName: value.name, toolCallId: str(value.tool_call_id) });
      return;
    }
    if (isRecord(value) && value.type === "tool_approval" && typeof value.name === "string") {
      out.push({ id, kind: "approval", value, toolName: value.name, toolCallId: str(value.tool_call_id) });
      return;
    }
    if (isRecord(value) && Array.isArray(value.action_requests)) {
      const first = value.action_requests[0] as { name?: unknown } | undefined;
      const toolName = typeof first?.name === "string" ? first.name : undefined;
      const call = toolName ? openCalls.findLast((c) => c.name === toolName) : undefined;
      out.push({ id, kind: "approval", value, toolName, toolCallId: call?.id });
      return;
    }
    out.push({ id, kind: "other", value });
  });
  return out;
}

function str(value: unknown): string | undefined {
  return typeof value === "string" && value ? value : undefined;
}

function payloadOf(response: InterruptResponse): unknown {
  return response.status === "resolved" ? response.payload : { cancelled: true };
}

/**
 * The `command.resume` value for answered interrupts: the plain answer when one
 * interrupt is pending, otherwise answers keyed by interrupt id (LangGraph
 * resumes several interrupts at the same checkpoint that way).
 */
export function resumeValue(interrupts: readonly PendingInterrupt[], answers: Record<string, InterruptResponse>): unknown {
  if (interrupts.length === 1) return payloadOf(answers[interrupts[0].id]);
  return Object.fromEntries(interrupts.map((i) => [i.id, payloadOf(answers[i.id])]));
}
