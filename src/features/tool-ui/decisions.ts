import type { InterruptResponse } from "@/lib/agent-server/agentTypes";

/** LangChain HumanInTheLoopMiddleware decision shapes. */
export type Decision =
  | { type: "approve" }
  | { type: "edit"; edited_action: { name: string; args: Record<string, unknown> } }
  | { type: "reject"; message?: string }
  | { type: "respond"; message: string };

interface ToolApprovalRequest {
  type: "tool_approval";
  tool_call_id: string;
  name: string;
  args: Record<string, unknown>;
  description?: string;
}

interface BatchedHitlRequest {
  action_requests: { name: string; args: Record<string, unknown>; description?: string }[];
  review_configs?: { action_name: string; allowed_decisions: string[] }[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export function isToolApproval(value: unknown): value is ToolApprovalRequest {
  return isRecord(value) && value.type === "tool_approval";
}

export function isBatchedHitl(value: unknown): value is BatchedHitlRequest {
  return isRecord(value) && Array.isArray(value.action_requests);
}

/**
 * Wraps a decision in the resume payload the interrupt expects:
 * - per-call HITL (`type: "tool_approval"`): the decision itself
 * - batched HITL (`action_requests`): `{decisions: [...]}`, one per action
 * - anything else: the decision itself (agree this contract with the agent team)
 */
export function decisionPayload(value: unknown, decision: Decision): InterruptResponse {
  if (isBatchedHitl(value)) {
    return { status: "resolved", payload: { decisions: value.action_requests.map(() => decision) } };
  }
  return { status: "resolved", payload: decision };
}

/** Which decisions the agent allows, when the interrupt says so. */
export function allowedDecisions(value: unknown, toolName: string): Set<Decision["type"]> {
  const all = new Set<Decision["type"]>(["approve", "edit", "reject"]);
  if (!isBatchedHitl(value) || !value.review_configs) return all;
  const config = value.review_configs.find((c) => c.action_name === toolName);
  return config ? new Set(config.allowed_decisions as Decision["type"][]) : all;
}

/** Arguments the agent wants to run the tool with, from the interrupt or the call. */
export function proposedArgs(value: unknown, fallback: Record<string, unknown> | undefined): Record<string, unknown> {
  if (isToolApproval(value)) return value.args;
  if (isBatchedHitl(value) && value.action_requests[0]) return value.action_requests[0].args;
  return fallback ?? {};
}
