import { Alert, Button, Group, Paper, Stack, Text } from "@mantine/core";
import { IconAlertCircle, IconRefresh } from "@tabler/icons-react";
import { memo, useMemo } from "react";
import { M365AgentAvatar } from "@/features/agents/AgentAvatar";
import { GenericApproval } from "@/features/tool-ui/GenericApproval";
import type { ActivityStep, AssistantItem, InterruptResponse, PendingInterrupt, Turn } from "@/lib/agent-server/agentTypes";
import { ActivityGroup } from "./ActivityGroup";
import { ReferenceChips } from "./ContextChips";
import { type FollowUpActions, FollowUpContext } from "@/features/rich-content/followups/FollowUps";
import { RichMarkdown } from "@/features/rich-content/RichMarkdown";
import { ToolOutput } from "./ToolOutput";
import type { AgentChat } from "./useAgentChat";
import classes from "./Transcript.module.css";

const NO_STEPS: ActivityStep[] = [];

interface InteractionProps {
  interrupts: PendingInterrupt[];
  interruptAnswers: Record<string, InterruptResponse>;
  /** A run is active (inputs are read-only meanwhile). */
  chatRunning: boolean;
  answerInterrupt: AgentChat["answerInterrupt"];
  respondToTool: AgentChat["respondToTool"];
}

/** One assistant message: its text, then what its tool calls show the user. */
const AssistantContent = memo(function AssistantContent({
  item, interrupts, interruptAnswers, chatRunning, answerInterrupt, respondToTool,
}: InteractionProps & { item: AssistantItem }) {
  return (
    <>
      {item.text && <RichMarkdown text={item.text} />}
      {item.toolCalls.map((call) => {
        const interrupt = interrupts.find((i) => i.toolCallId === call.id);
        return (
          <ToolOutput
            key={call.id}
            call={call}
            interrupt={interrupt}
            answer={interrupt ? interruptAnswers[interrupt.id] : undefined}
            onAnswer={answerInterrupt}
            onRespond={respondToTool}
            running={chatRunning}
          />
        );
      })}
    </>
  );
});

/**
 * One turn: the user's message, the collapsed "Reasoning and tool calls" group, then
 * the answer. Memoised, and unchanged turns keep their identity (see groupTurns), so a
 * streamed token re-renders only the turn it belongs to.
 */
const TurnView = memo(function TurnView({ turn, running, durationSeconds, askingAgent, chatAgentId, followUps, ...interaction }: InteractionProps & {
  turn: Turn;
  /** The agent is working on this turn now. */
  running: boolean;
  durationSeconds?: number;
  askingAgent?: string;
  chatAgentId?: string;
  /** What this turn's follow-up buttons do; null for every turn but the last, which hides them. */
  followUps: FollowUpActions | null;
}) {
  // A message sent to a Microsoft 365 agent: that agent answers. It says so above the message,
  // unless the whole chat is with it.
  const to = turn.user?.m365Agent;
  const asking = to?.name ?? askingAgent;
  return (
    <Stack gap="md">
      {turn.user && (
        <Stack gap={6}>
          {to && to.id !== chatAgentId && (
            <Group justify="flex-end" gap={6} wrap="nowrap">
              <M365AgentAvatar agent={to} size={16} />
              <Text size="xs" c="dimmed">To {to.name ?? "a Microsoft 365 agent"}</Text>
            </Group>
          )}
          <Group justify="flex-end">
            <Paper className={classes.userBubble} px="md" py="xs">
              <Text size="sm" style={{ whiteSpace: "pre-wrap" }}>
                {turn.user.text}
              </Text>
            </Paper>
          </Group>
          {turn.user.references && <ReferenceChips references={turn.user.references} />}
        </Stack>
      )}
      <ActivityGroup steps={turn.steps} running={running} durationSeconds={durationSeconds} interrupts={interaction.interrupts} askingAgent={asking} />
      <FollowUpContext.Provider value={followUps}>
        {turn.assistant.map((item) => (
          <AssistantContent key={item.id} item={item} {...interaction} />
        ))}
      </FollowUpContext.Provider>
    </Stack>
  );
});

export function Transcript({ chat, durations, onFollowUp, askingAgent, chatAgentId }: {
  chat: AgentChat;
  durations: Record<string, number>;
  /** The agent every message is relayed to (a Microsoft 365 agent); see ActivityGroup. */
  askingAgent?: string;
  /** Its id: a message to another one (sent with "@") is labelled with that agent's name. */
  chatAgentId?: string;
  /** Sends a follow-up the answer offered, as the composer would. Keep its identity. */
  onFollowUp: (text: string) => void;
}) {
  const { transcript, turns, running, interrupts, interruptAnswers, error } = chat;
  const followUpsDisabled = running || chat.blockedByInterrupt;
  const followUps = useMemo(() => ({ send: onFollowUp, disabled: followUpsDisabled }), [onFollowUp, followUpsDisabled]);
  const toolCallIds = new Set(transcript.flatMap((i) => (i.kind === "assistant" ? i.toolCalls.map((t) => t.id) : [])));
  // Interrupts not tied to a visible tool call (e.g. interrupt() in a graph node) render on their own.
  const looseInterrupts = interrupts.filter((i) => !i.toolCallId || !toolCallIds.has(i.toolCallId));
  const interaction: InteractionProps = {
    interrupts,
    interruptAnswers,
    chatRunning: running,
    answerInterrupt: chat.answerInterrupt,
    respondToTool: chat.respondToTool,
  };

  return (
    <Stack gap="xl" className={classes.transcript}>
      {turns.map((turn, index) => (
        <TurnView key={turn.id} turn={turn} running={running && index === turns.length - 1}
          durationSeconds={durations[turn.id]} askingAgent={askingAgent} chatAgentId={chatAgentId} followUps={index === turns.length - 1 ? followUps : null} {...interaction} />
      ))}

      {running && turns.length === 0 && <ActivityGroup steps={NO_STEPS} running interrupts={interrupts} askingAgent={askingAgent} />}

      {looseInterrupts.map((interrupt) => (
        <Paper key={interrupt.id} withBorder radius="sm" p="sm">
          <GenericApproval
            interrupt={interrupt}
            answer={interruptAnswers[interrupt.id]}
            onAnswer={(r) => void chat.answerInterrupt(interrupt.id, r)}
            disabled={running}
          />
        </Paper>
      ))}

      {error && !running && (
        <Alert color="red" variant="light" icon={<IconAlertCircle size={18} />} title="Something went wrong">
          <Stack gap="xs" align="flex-start">
            <Text size="sm">{error.message}</Text>
            <Button size="xs" variant="light" color="red" leftSection={<IconRefresh size={14} />} onClick={() => void chat.retry()}>
              Retry
            </Button>
          </Stack>
        </Alert>
      )}
    </Stack>
  );
}
