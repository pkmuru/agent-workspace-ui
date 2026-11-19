import { ActionIcon, Alert, Badge, Group, Loader, Paper, Stack, Text, ThemeIcon, Tooltip } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { IconAlertTriangle, IconCode, IconTool } from "@tabler/icons-react";
import type { InterruptResponse, PendingInterrupt, ToolCallStatus, ToolCallView } from "@/agent/types";
import { GenericApproval } from "@/tools/components/GenericApproval";
import { JsonFallback } from "@/tools/components/JsonFallback";
import { toolRegistry } from "@/tools/registry";

export interface ToolCallCardProps {
  call: ToolCallView;
  interrupt?: PendingInterrupt;
  answer?: InterruptResponse;
  onAnswer: (interruptId: string, response: InterruptResponse) => void;
  onRespond: (toolCallId: string, result: unknown) => void;
  running: boolean;
}

const isDeclined = (call: ToolCallView) => /reject|declin|did not approve/i.test(call.resultText ?? "");

function StatusBadge({ call }: { call: ToolCallView }) {
  const map: Record<ToolCallStatus, { color: string; label: string } | null> = {
    running: { color: "blue", label: "Working" },
    awaiting_input: { color: "violet", label: "Your input needed" },
    awaiting_approval: { color: "orange", label: "Approval needed" },
    complete: null,
    error: { color: isDeclined(call) ? "gray" : "red", label: isDeclined(call) ? "Declined" : "Failed" },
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

function Body({ call, interrupt, answer, onAnswer, onRespond, running }: ToolCallCardProps) {
  const ui = toolRegistry[call.name];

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

  switch (call.status) {
    case "complete":
      return ui?.renderResult?.({ call }) ?? <JsonFallback value={call.result} text={call.resultText} />;
    case "error":
      return (
        <Alert variant="light" color={isDeclined(call) ? "gray" : "red"} icon={<IconAlertTriangle size={16} />} p="xs">
          <Text size="sm">{call.resultText || call.error}</Text>
        </Alert>
      );
    case "running":
      return null;
    default:
      return (
        <Text size="sm" c="dimmed">
          No result. The run ended before this step finished.
        </Text>
      );
  }
}

/** One tool call in the conversation, rendered through the tool registry. */
export function ToolCallCard(props: ToolCallCardProps) {
  const { call, running } = props;
  const ui = toolRegistry[call.name];
  const Icon = ui?.icon ?? IconTool;
  const [showDetails, details] = useDisclosure(false);
  const label = typeof ui?.label === "function" ? ui.label(call) : ui?.label;
  const title = call.status === "running" ? (ui?.runningLabel ?? `Running ${call.name}`) : (label ?? call.name);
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
          <Tooltip label={showDetails ? "Hide details" : "Show tool call details"}>
            <ActionIcon variant="subtle" color="gray" size="sm" onClick={details.toggle} aria-label="Toggle tool call details">
              <IconCode size={14} />
            </ActionIcon>
          </Tooltip>
        </Group>
        <Body {...props} running={running} />
        {showDetails && (
          <Stack gap="xs">
            <Text size="xs" c="dimmed">
              {call.name} · {call.id}
            </Text>
            <JsonFallback title="Arguments" value={call.args} text={call.argsText} />
            {call.resultText !== undefined && <JsonFallback title="Result" value={call.result} text={call.resultText} />}
          </Stack>
        )}
      </Stack>
    </Paper>
  );
}
