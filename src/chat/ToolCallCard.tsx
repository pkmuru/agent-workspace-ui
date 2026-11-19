import { ActionIcon, Alert, Badge, Group, Loader, Paper, Stack, Text, ThemeIcon, Tooltip } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { IconAlertTriangle, IconCode, IconTool } from "@tabler/icons-react";
import { type ReactNode, memo, useId } from "react";
import type { InterruptResponse, PendingInterrupt, ToolCallStatus, ToolCallView } from "@/agent/types";
import { GenericApproval } from "@/tools/components/GenericApproval";
import { toolRegistry } from "@/tools/registry";
import type { ToolUi } from "@/tools/types";
import { ToolCallDetails } from "./ToolCallDetails";

export interface ToolCallCardProps {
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
    running: { color: "blue", label: "Working" },
    awaiting_input: { color: "violet", label: "Your input needed" },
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
 * What the card shows for the user, always (never behind the details toggle):
 * - something to answer (an approval, a tool asking for input);
 * - a tool's own result view (inbox, articles ...): the agent's reply relies on it;
 * - a failure: a short message.
 * Raw data (arguments, JSON results of tools without a view) is in the details.
 */
function UserContent({ call, interrupt, answer, onAnswer, onRespond, running, ui, label }: ToolCallCardProps & {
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
          This result doesn't have the shape the {label} view expects. Open the details to see it.
        </Text>
      )
    );
  }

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
 * One tool call in the conversation, rendered through the tool registry. What is
 * meant for the user is always shown; the raw call (arguments, result, interrupt)
 * opens with "Show tool call details" and starts closed.
 * Memoised: while a reply streams, cards whose call did not change are skipped.
 */
export const ToolCallCard = memo(function ToolCallCard(props: ToolCallCardProps) {
  const { call, interrupt } = props;
  const ui = toolRegistry[call.name];
  const Icon = ui?.icon ?? IconTool;
  const [showDetails, { toggle }] = useDisclosure(false);
  const detailsId = useId();
  const label = (typeof ui?.label === "function" ? ui.label(call) : ui?.label) ?? call.name;
  const title = call.status === "running" ? (ui?.runningLabel ?? `Running ${call.name}`) : label;
  const highlight = call.status === "awaiting_input" || call.status === "awaiting_approval";

  return (
    <Paper withBorder radius="md" p="sm" shadow={highlight ? "sm" : undefined}
      style={highlight ? { borderColor: "var(--mantine-primary-color-light-color)" } : undefined}
      data-testid={`tool-${call.name}`}>
      <Stack gap="sm">
        <Group justify="space-between" wrap="nowrap" gap="xs">
          <Group gap="xs" wrap="nowrap" style={{ minWidth: 0 }}>
            <ThemeIcon variant="light" size="md" radius="md">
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
          <Tooltip label={showDetails ? "Hide tool call details" : "Show tool call details"}>
            <ActionIcon variant={showDetails ? "light" : "subtle"} color="gray" size="sm" onClick={toggle}
              aria-label="Tool call details" aria-expanded={showDetails} aria-controls={detailsId}>
              <IconCode size={14} />
            </ActionIcon>
          </Tooltip>
        </Group>
        <UserContent {...props} ui={ui} label={label} />
        {showDetails && <ToolCallDetails id={detailsId} call={call} interrupt={interrupt} />}
      </Stack>
    </Paper>
  );
});
