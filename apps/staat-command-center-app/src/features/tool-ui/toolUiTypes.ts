import type { Icon } from "@tabler/icons-react";
import type { ReactNode } from "react";
import type { InterruptResponse, PendingInterrupt, ToolCallView } from "@/lib/agent-server/agentTypes";

export interface ResultRenderProps {
  call: ToolCallView;
}

export interface InputToolRenderProps {
  call: ToolCallView;
  /** Answer the tool; the paused run resumes with this as the tool result. */
  respond: (result: unknown) => void;
  /** True while a run is active (inputs should be read-only). */
  disabled: boolean;
}

export interface ApprovalRenderProps {
  call: ToolCallView;
  interrupt: PendingInterrupt;
  /** The answer already given, when several interrupts are being collected. */
  answer?: InterruptResponse;
  onAnswer: (response: InterruptResponse) => void;
  disabled: boolean;
}

/** How one tool appears in the conversation. */
export interface ToolUi {
  /** Shown while the tool runs, e.g. "Checking your inbox". */
  runningLabel: string;
  /** Shown otherwise, e.g. "Inbox"; a function can vary it by status. */
  label: string | ((call: ToolCallView) => string);
  icon: Icon;
  /** Backend tool: renders the result. Return null to fall back to raw JSON. */
  renderResult?: (props: ResultRenderProps) => ReactNode;
  /**
   * Tool that asks the user (it pauses with a `user_input` interrupt). Rendered in
   * every state: as a form while waiting, as a read-only summary afterwards.
   */
  input?: { render: (props: InputToolRenderProps) => ReactNode };
  /** Custom UI when the agent pauses on this tool for approval. */
  renderApproval?: (props: ApprovalRenderProps) => ReactNode;
}
