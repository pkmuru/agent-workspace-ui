import { type Icon, IconTool } from "@tabler/icons-react";
import type { ToolCallView } from "@/lib/agent-server/agentTypes";
import { humanizeToolName } from "@/lib/format";
import { toolRegistry } from "./registry";
import type { ToolUi } from "./toolUiTypes";

export interface ToolPresentation {
  ui: ToolUi | undefined;
  icon: Icon;
  /** Title of the tool's own view in the conversation, e.g. "Inbox". */
  label: string;
  /** Title of the tool's row in the "Reasoning and tool calls" group. */
  stepTitle: string;
}

/** How a tool call is named and drawn, from the registry or from its name. */
export function toolPresentation(call: ToolCallView): ToolPresentation {
  const ui = toolRegistry[call.name];
  const name = humanizeToolName(call.name);
  const label = (typeof ui?.label === "function" ? ui.label(call) : ui?.label) ?? name;
  const stepTitle = call.status === "running" && ui?.runningLabel ? ui.runningLabel : `Using tool: ${name}`;
  return { ui, icon: ui?.icon ?? IconTool, label, stepTitle };
}
