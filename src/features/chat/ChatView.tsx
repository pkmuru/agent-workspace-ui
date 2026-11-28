import { Box, Button, Center, Group, Loader, ScrollArea, Stack, Text, Tooltip, UnstyledButton } from "@mantine/core";
import { IconArrowsExchange, IconFolder } from "@tabler/icons-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/auth/AuthContext";
import { AgentAvatar } from "@/features/agents/AgentAvatar";
import type { AgentInfo } from "@/features/agents/useAssistants";
import { ChatActionsContext } from "@/features/tool-ui/ChatActions";
import { useAgentClient } from "@/lib/agent-server/AgentClientContext";
import type { TranscriptItem } from "@/lib/agent-server/agentTypes";
import { Composer } from "./Composer";
import { EmptyState } from "./EmptyState";
import { lastTurnId } from "./transcript";
import { Transcript } from "./Transcript";
import { useAgentChat } from "./useAgentChat";

interface ChatViewProps {
  agent: AgentInfo;
  /** null for a new conversation; the server assigns the id on the first message. */
  threadId: string | null;
  onThreadId: (threadId: string) => void;
  onSwitchAgent: () => void;
  /** Called after a run settles so the conversation list can refresh. */
  onSettled: () => void;
  /** The project the chat is in (shown as a link to the project page). */
  project?: { id: string; name: string };
  onOpenProject?: () => void;
}

export function ChatView({ agent, threadId, onThreadId, onSwitchAgent, onSettled, project, onOpenProject }: ChatViewProps) {
  const { getApiToken } = useAuth();
  const { client } = useAgentClient();
  const chat = useAgentChat({ client, assistantId: agent.id, threadId, onThreadId });
  const viewport = useRef<HTMLDivElement>(null);
  const pinnedToBottom = useRef(true);

  const actions = useMemo(
    () => ({ send: chat.send, running: chat.running, getApiToken }),
    [chat.send, chat.running, getApiToken],
  );

  const { send } = chat;
  const onSend = useCallback(
    (text: string) => {
      pinnedToBottom.current = true;
      void send(text);
    },
    [send],
  );

  // Follow new content only while the user is at the bottom.
  useLayoutEffect(() => {
    const el = viewport.current;
    if (el && pinnedToBottom.current) el.scrollTop = el.scrollHeight;
  }, [chat.transcript, chat.running, chat.error, chat.interrupts]);

  const wasRunning = useRef(false);
  useEffect(() => {
    if (wasRunning.current && !chat.running) onSettled();
    wasRunning.current = chat.running;
  }, [chat.running, onSettled]);

  const durations = useTurnDurations(chat.running, chat.transcript);
  const empty = chat.transcript.length === 0 && !chat.running;

  return (
    <ChatActionsContext.Provider value={actions}>
      <Stack gap={0} h="100%">
        <Group px={{ base: "sm", sm: "lg" }} py={8} gap="sm" wrap="nowrap" justify="space-between"
          style={{ borderBottom: "1px solid var(--mantine-color-default-border)" }}>
          <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
            {project && (
              <Group gap={6} wrap="nowrap" style={{ minWidth: 0, flexShrink: 1, maxWidth: "40%" }}>
                <UnstyledButton onClick={onOpenProject} aria-label={`Open project ${project.name}`}
                  style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                  <IconFolder size={16} style={{ flexShrink: 0 }} />
                  <Text size="sm" c="dimmed" truncate>
                    {project.name}
                  </Text>
                </UnstyledButton>
                <Text size="sm" c="dimmed" aria-hidden>
                  /
                </Text>
              </Group>
            )}
            <AgentAvatar agent={agent} size={30} />
            <Box style={{ minWidth: 0 }}>
              <Text size="sm" fw={600} truncate data-testid="chat-agent-name">
                {agent.name}
              </Text>
              {agent.description && (
                <Text size="xs" c="dimmed" truncate visibleFrom="sm">
                  {agent.description}
                </Text>
              )}
            </Box>
          </Group>
          <Tooltip label="Start a new chat with another agent">
            <Button size="xs" variant="default" leftSection={<IconArrowsExchange size={14} />} onClick={onSwitchAgent}
              style={{ flexShrink: 0 }}>
              Switch agent
            </Button>
          </Tooltip>
        </Group>
        <ScrollArea
          viewportRef={viewport}
          style={{ flex: 1 }}
          onScrollPositionChange={() => {
            const el = viewport.current;
            if (el) pinnedToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
          }}
        >
          <Box px={{ base: "sm", sm: "lg" }} py="lg">
            {chat.loadingThread ? (
              <Center py="xl">
                <Loader size="sm" aria-label="Loading conversation" />
              </Center>
            ) : empty && !chat.error ? (
              <EmptyState agent={agent} onPick={(text) => void chat.send(text)} disabled={chat.running} />
            ) : (
              <Transcript chat={chat} durations={durations} />
            )}
          </Box>
        </ScrollArea>
        <Box px={{ base: "sm", sm: "lg" }} pb={{ base: "sm", sm: "lg" }} pt="xs">
          <Box maw={860} mx="auto">
            <Composer
              running={chat.running}
              blocked={chat.blockedByInterrupt}
              onSend={onSend}
              onStop={chat.stop}
            />
          </Box>
        </Box>
      </Stack>
    </ChatActionsContext.Provider>
  );
}

/**
 * How long the agent worked on each turn, in seconds, keyed by turn id (see groupTurns).
 * Only runs watched in this view are timed; a run resumed after an approval adds to its
 * turn's total.
 */
function useTurnDurations(running: boolean, transcript: TranscriptItem[]): Record<string, number> {
  const [durations, setDurations] = useState<Record<string, number>>({});
  const startedAt = useRef<number | null>(null);
  const latestTranscript = useRef(transcript);
  useLayoutEffect(() => {
    latestTranscript.current = transcript;
  });

  useEffect(() => {
    if (running) {
      startedAt.current = Date.now();
      return;
    }
    if (startedAt.current === null) return;
    const seconds = (Date.now() - startedAt.current) / 1000;
    startedAt.current = null;
    // The turn is read when the run ends: the new user message is in the transcript by then.
    const turnId = lastTurnId(latestTranscript.current);
    if (turnId) setDurations((prev) => ({ ...prev, [turnId]: (prev[turnId] ?? 0) + seconds }));
  }, [running]);

  return durations;
}
