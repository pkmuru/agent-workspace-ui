import { ActionIcon, Box, Code, CopyButton, Group, Stack, Table, Text, Tooltip } from "@mantine/core";
import { IconCheck, IconCopy } from "@tabler/icons-react";
import { memo, useMemo } from "react";
import type { PendingInterrupt, ToolCallView } from "@/lib/agent-server/agentTypes";
import { CodePreview, displayValue } from "@/ui/CodePreview";

function Section({ title, copy, children }: { title: string; copy?: string; children: React.ReactNode }) {
  return (
    <Stack gap={4}>
      <Group gap={4} justify="space-between">
        <Text size="xs" c="dimmed" fw={600} tt="uppercase">
          {title}
        </Text>
        {copy !== undefined && (
          <CopyButton value={copy}>
            {({ copied, copy: doCopy }) => (
              <Tooltip label={copied ? "Copied" : `Copy ${title.toLowerCase()}`}>
                <ActionIcon size="xs" variant="subtle" color="gray" onClick={doCopy} aria-label={`Copy ${title.toLowerCase()}`}>
                  {copied ? <IconCheck size={12} /> : <IconCopy size={12} />}
                </ActionIcon>
              </Tooltip>
            )}
          </CopyButton>
        )}
      </Group>
      {children}
    </Stack>
  );
}

function ArgsTable({ args }: { args: Record<string, unknown> }) {
  const entries = Object.entries(args);
  if (entries.length === 0) {
    return (
      <Text size="xs" c="dimmed">
        No arguments
      </Text>
    );
  }
  return (
    <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={4} horizontalSpacing="xs" layout="fixed">
      <Table.Tbody>
        {entries.map(([key, value]) => (
          <Table.Tr key={key}>
            <Table.Td w="30%" ff="monospace" fw={600} style={{ verticalAlign: "top", wordBreak: "break-word" }}>
              {key}
            </Table.Td>
            <Table.Td>
              <CodePreview plain text={displayValue(value)} maxLines={8} maxChars={600} />
            </Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  );
}

function noResultText(call: ToolCallView): string {
  if (call.status === "incomplete") return "No result: the run ended before this step finished.";
  if (call.status === "awaiting_input" || call.status === "awaiting_approval") return "No result yet: waiting for you.";
  return "No result yet.";
}

/**
 * What the agent actually sent and got back for one tool call, in the style of
 * LangChain's Agent Chat UI: tool name and call id, the arguments as a table, the
 * interrupt payload while the agent waits, and the result (long text collapsed).
 * Shown when the user expands a tool card.
 */
export const ToolCallDetails = memo(function ToolCallDetails({ id, call, interrupt }: {
  id?: string;
  call: ToolCallView;
  interrupt?: PendingInterrupt;
}) {
  const resultText = useMemo(
    () => (call.result !== undefined ? displayValue(call.result) : call.resultText),
    [call.result, call.resultText],
  );
  const interruptText = useMemo(() => (interrupt ? displayValue(interrupt.value) : ""), [interrupt]);
  return (
    <Box id={id} p="xs" data-testid="tool-call-details"
      style={{ border: "1px dashed var(--mantine-color-default-border)", borderRadius: "var(--mantine-radius-sm)" }}>
      <Stack gap="xs">
        <Group gap={6} wrap="wrap">
          <Text size="xs" c="dimmed">
            Tool
          </Text>
          <Code fz="xs">{call.name}</Code>
          <Text size="xs" c="dimmed">
            call id
          </Text>
          <Code fz="xs">{call.id}</Code>
        </Group>

        <Section title="Arguments" copy={call.argsText}>
          {call.args ? <ArgsTable args={call.args} /> : <CodePreview text={call.argsText} />}
        </Section>

        {interrupt && (
          <Section title={`Interrupt (${interrupt.kind})`} copy={interruptText}>
            <Text size="xs" c="dimmed" ff="monospace">
              id {interrupt.id}
            </Text>
            <CodePreview text={interruptText} />
          </Section>
        )}

        {resultText !== undefined ? (
          <Section title={call.status === "error" ? "Result (error)" : "Result"} copy={call.resultText ?? resultText}>
            {call.resultNote && (
              <Text size="xs" c="dimmed">
                Note added by the agent framework: {call.resultNote}
              </Text>
            )}
            <CodePreview text={resultText} />
          </Section>
        ) : (
          <Text size="xs" c="dimmed">
            {noResultText(call)}
          </Text>
        )}
      </Stack>
    </Box>
  );
});
