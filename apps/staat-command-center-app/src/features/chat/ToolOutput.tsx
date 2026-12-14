import { Alert, Badge, Group, Loader, Paper, Stack, Text, ThemeIcon, Tooltip } from "@mantine/core";
import { IconAlertTriangle } from "@tabler/icons-react";
import { type ReactNode, memo } from "react";
import { Blocks } from "@/features/rich-content/Blocks";
import { blocksOf } from "@/features/rich-content/toolBlocks";
import { GenericApproval } from "@/features/tool-ui/GenericApproval";
import { toolPresentation } from "@/features/tool-ui/presentation";
import type { ToolUi } from "@/features/tool-ui/toolUiTypes";
import type { InterruptResponse, PendingInterrupt, ToolCallStatus, ToolCallView } from "@/lib/agent-server/agentTypes";

export interface ToolOutputProps {
  call: ToolCallView;
  interrupt?: PendingInterrupt;
  answer?: InterruptResponse;
  onAnswer: (interruptId: string, response: InterruptResponse) => void;
  onRespond: (toolCallId: string, result: unknown) => void;
  running: boolean;
}

const ERROR_PREVIEW_CHARS = 500;

function StatusBadge({ call }: { call: ToolCallView }) {
  const map: Record<ToolCallStatus, { color: string; label: string } | null> = {
    running: { color: "gray", label: "Working" },
    awaiting_input: { color: "orange", label: "Your input needed" },
    awaiting_approval: { color: "orange", label: "Approval needed" },
    complete: null,
    error: { color: call.declined ? "gray" : "red", label: call.declined ? "Declined" : "Failed" },
    incomplete: { color: "gray", label: "Stopped" },
  };
  const entry = map[call.status];
  if (!entry) return null;
  return (
    <Badge size="sm" variant="light" color={entry.color} leftSection={call.status === "running" ? <Loader size={10} color={entry.color} /> : undefined}>
      {entry.label}
    </Badge>
  );
}

/**
 * What a tool call shows the user in the conversation:
 * - something to answer (an approval, a tool asking for input);
 * - a tool's own result view (inbox, articles ...): the agent's reply relies on it;
 * - the blocks a tool returned (a table, a chart, a diagram, an image);
 * - a failure: a short message.
 * null when there is nothing for the user; the raw call is in the "Reasoning and tool calls" group.
 */
function userContent({ call, interrupt, answer, onAnswer, onRespond, running, ui, label }: ToolOutputProps & {
  ui: ToolUi | undefined;
  label: string;
}): ReactNode {
  if (call.status === "awaiting_approval" && interrupt) {
    const props = { call, interrupt, answer, onAnswer: (r: InterruptResponse) => onAnswer(interrupt.id, r), disabled: running };
    return ui?.renderApproval ? ui.renderApproval(props) : <GenericApproval {...props} />;
  }

  if (ui?.input) {
    return ui.input.render({ call, respond: (result) => onRespond(call.id, result), disabled: running || !!answer });
  }

  if (call.status === "awaiting_input" && interrupt) {
    // A tool asked for input but has no widget yet: answer through the generic card.
    return <GenericApproval interrupt={interrupt} answer={answer} onAnswer={(r) => onAnswer(interrupt.id, r)} disabled={running} />;
  }

  if (call.status === "complete" && ui?.renderResult) {
    return (
      ui.renderResult({ call }) ?? (
        <Text size="xs" c="dimmed">
          This result doesn't have the shape the {label} view expects. Its raw data is under "Reasoning and tool calls".
        </Text>
      )
    );
  }

  // A tool without a view of its own that returned blocks (a table, a chart, an image ...).
  const blocks = blocksOf(call);
  if (blocks) return <Blocks blocks={blocks} />;

  if (call.status === "error") {
    const text = call.resultText || call.error || "The tool failed.";
    return (
      <Alert variant="light" color={call.declined ? "gray" : "red"} icon={<IconAlertTriangle size={16} />} p="xs">
        <Text size="sm" style={{ wordBreak: "break-word" }}>
          {text.length > ERROR_PREVIEW_CHARS ? `${text.slice(0, ERROR_PREVIEW_CHARS)}…` : text}
        </Text>
      </Alert>
    );
  }

  return null;
}

/**
 * A tool call's user-facing part, always visible in the conversation (never behind a
 * toggle). Renders nothing for a tool without a view of its own.
 * Memoised: while a reply streams, outputs whose call did not change are skipped.
 */
export const ToolOutput = memo(function ToolOutput(props: ToolOutputProps) {
  const { call } = props;
  const { ui, icon: Icon, label } = toolPresentation(call);
  const content = userContent({ ...props, ui, label });
  if (content === null || content === undefined || content === false) return null;

  const title = call.status === "running" ? (ui?.runningLabel ?? label) : label;
  const highlight = call.status === "awaiting_input" || call.status === "awaiting_approval";

  return (
    <Paper withBorder radius="sm" p="sm" shadow={highlight ? "sm" : undefined}
      style={highlight ? { borderColor: "var(--mantine-primary-color-filled)" } : undefined}
      data-testid={`tool-${call.name}`}>
      <Stack gap="sm">
        <Group gap="xs" wrap="nowrap" style={{ minWidth: 0 }}>
          <ThemeIcon variant="light" size="md" radius="sm">
            <Icon size={16} />
          </ThemeIcon>
          <Text size="sm" fw={600} truncate>
            {title}
          </Text>
          <StatusBadge call={call} />
          {call.resultNote && (
            <Tooltip label={call.resultNote} multiline w={320}>
              <Badge size="sm" variant="light" color="grape">
                Edited by you
              </Badge>
            </Tooltip>
          )}
        </Group>
        {content}
      </Stack>
    </Paper>
  );
});
