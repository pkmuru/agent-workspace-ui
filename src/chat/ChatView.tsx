import { Box, Button, Center, Group, Loader, ScrollArea, Stack, Text, Tooltip } from "@mantine/core";
import { IconArrowsExchange } from "@tabler/icons-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useAgentClient } from "@/agent/AgentClientContext";
import { useAgentChat } from "@/agent/useAgentChat";
import { AgentAvatar } from "@/agents/AgentAvatar";
import type { AgentInfo } from "@/agents/useAssistants";
import { useAuth } from "@/auth/AuthContext";
import { ChatActionsContext } from "./ChatActions";
import { Composer } from "./Composer";
import { EmptyState } from "./EmptyState";
import { Transcript } from "./Transcript";

interface ChatViewProps {
  agent: AgentInfo;
  /** null for a new conversation; the server assigns the id on the first message. */
  threadId: string | null;
  onThreadId: (threadId: string) => void;
  onSwitchAgent: () => void;
  /** Called after a run settles so the conversation list can refresh. */
  onSettled: () => void;
}

export function ChatView({ agent, threadId, onThreadId, onSwitchAgent, onSettled }: ChatViewProps) {
  const { getAccessToken } = useAuth();
  const { client } = useAgentClient();
  const chat = useAgentChat({ client, assistantId: agent.id, threadId, onThreadId });
  const viewport = useRef<HTMLDivElement>(null);
  const pinnedToBottom = useRef(true);

  const actions = useMemo(
    () => ({ send: chat.send, running: chat.running, getAccessToken }),
    [chat.send, chat.running, getAccessToken],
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

  const empty = chat.transcript.length === 0 && !chat.running;

  return (
    <ChatActionsContext.Provider value={actions}>
      <Stack gap={0} h="100%">
        <Group px={{ base: "sm", sm: "lg" }} py={8} gap="sm" wrap="nowrap" justify="space-between"
          style={{ borderBottom: "1px solid var(--mantine-color-default-border)" }}>
          <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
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
              <Transcript chat={chat} agent={agent} />
            )}
          </Box>
        </ScrollArea>
        <Box px={{ base: "sm", sm: "lg" }} pb={{ base: "sm", sm: "lg" }} pt="xs">
          <Box maw={860} mx="auto">
            <Composer
              running={chat.running}
              blocked={chat.blockedByInterrupt}
              placeholder={`Message ${agent.name}…`}
              onSend={onSend}
              onStop={chat.stop}
            />
          </Box>
        </Box>
      </Stack>
    </ChatActionsContext.Provider>
  );
}
