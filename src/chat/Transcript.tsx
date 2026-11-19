import { Alert, Box, Button, Group, Loader, Paper, Stack, Text, ThemeIcon } from "@mantine/core";
import { IconAlertCircle, IconRefresh } from "@tabler/icons-react";
import { memo } from "react";
import type { AgentChat } from "@/agent/useAgentChat";
import type { InterruptResponse, PendingInterrupt, TranscriptItem } from "@/agent/types";
import type { AgentInfo } from "@/agents/useAssistants";
import { GenericApproval } from "@/tools/components/GenericApproval";
import { Markdown } from "./Markdown";
import { ToolCallCard } from "./ToolCallCard";
import classes from "./Transcript.module.css";

type AgentLook = Pick<AgentInfo, "icon" | "color" | "name">;

function AssistantAvatar({ agent, hidden }: { agent: AgentLook; hidden?: boolean }) {
  const Icon = agent.icon;
  return (
    <ThemeIcon size={30} radius="xl" variant="light" color={agent.color} aria-label={agent.name}
      style={{ visibility: hidden ? "hidden" : undefined, flexShrink: 0 }}>
      <Icon size={16} />
    </ThemeIcon>
  );
}

interface RowProps {
  item: TranscriptItem;
  /** Follows another assistant item: no second avatar. */
  continued: boolean;
  agent: AgentLook;
  interrupts: PendingInterrupt[];
  interruptAnswers: Record<string, InterruptResponse>;
  running: boolean;
  answerInterrupt: AgentChat["answerInterrupt"];
  respondToTool: AgentChat["respondToTool"];
}

/**
 * One message. Memoised, and every prop keeps its identity while it is unchanged
 * (see useAgentChat), so a streamed token re-renders only the message it belongs to.
 */
const TranscriptRow = memo(function TranscriptRow({
  item, continued, agent, interrupts, interruptAnswers, running, answerInterrupt, respondToTool,
}: RowProps) {
  if (item.kind === "user") {
    return (
      <Group justify="flex-end">
        <Paper className={classes.userBubble} px="md" py="xs" radius="lg">
          <Text size="sm" style={{ whiteSpace: "pre-wrap" }}>
            {item.text}
          </Text>
        </Paper>
      </Group>
    );
  }
  return (
    <Group align="flex-start" wrap="nowrap" gap="sm">
      <AssistantAvatar agent={agent} hidden={continued} />
      <Stack gap="sm" className={classes.assistantColumn}>
        {item.text && <Markdown text={item.text} />}
        {item.toolCalls.map((call) => {
          const interrupt = interrupts.find((i) => i.toolCallId === call.id);
          return (
            <ToolCallCard
              key={call.id}
              call={call}
              interrupt={interrupt}
              answer={interrupt ? interruptAnswers[interrupt.id] : undefined}
              onAnswer={answerInterrupt}
              onRespond={respondToTool}
              running={running}
            />
          );
        })}
      </Stack>
    </Group>
  );
});

export function Transcript({ chat, agent }: { chat: AgentChat; agent: AgentLook }) {
  const { transcript, running, interrupts, interruptAnswers, error } = chat;
  const toolCallIds = new Set(transcript.flatMap((i) => (i.kind === "assistant" ? i.toolCalls.map((t) => t.id) : [])));
  // Interrupts not tied to a visible tool call (e.g. interrupt() in a graph node) render on their own.
  const looseInterrupts = interrupts.filter((i) => !i.toolCallId || !toolCallIds.has(i.toolCallId));

  const last = transcript[transcript.length - 1];
  const streamingText = last?.kind === "assistant" && last.text.length > 0 && last.toolCalls.length === 0;
  const toolRunning = last?.kind === "assistant" && last.toolCalls.some((t) => t.status === "running");
  const showThinking = running && !streamingText && !toolRunning;

  return (
    <Stack gap="lg" className={classes.transcript}>
      {transcript.map((item, index) => (
        <TranscriptRow
          key={item.id}
          item={item}
          continued={item.kind === "assistant" && transcript[index - 1]?.kind === "assistant"}
          agent={agent}
          interrupts={interrupts}
          interruptAnswers={interruptAnswers}
          running={running}
          answerInterrupt={chat.answerInterrupt}
          respondToTool={chat.respondToTool}
        />
      ))}

      {looseInterrupts.map((interrupt) => (
        <Group key={interrupt.id} align="flex-start" wrap="nowrap" gap="sm">
          <AssistantAvatar agent={agent} />
          <Paper withBorder radius="md" p="sm" className={classes.assistantColumn}>
            <GenericApproval
              interrupt={interrupt}
              answer={interruptAnswers[interrupt.id]}
              onAnswer={(r) => void chat.answerInterrupt(interrupt.id, r)}
              disabled={running}
            />
          </Paper>
        </Group>
      ))}

      {showThinking && (
        <Group gap="sm" aria-live="polite">
          <AssistantAvatar agent={agent} hidden={last?.kind === "assistant"} />
          <Loader type="dots" size="sm" />
        </Group>
      )}

      {error && !running && (
        <Box pl={42}>
          <Alert color="red" variant="light" icon={<IconAlertCircle size={18} />} title="Something went wrong">
            <Stack gap="xs" align="flex-start">
              <Text size="sm">{error.message}</Text>
              <Button size="xs" variant="light" color="red" leftSection={<IconRefresh size={14} />} onClick={() => void chat.retry()}>
                Retry
              </Button>
            </Stack>
          </Alert>
        </Box>
      )}
    </Stack>
  );
}
