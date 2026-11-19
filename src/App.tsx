import { ActionIcon, Alert, AppShell, Avatar, Box, Burger, Button, Center, Group, Loader, Menu, NavLink, ScrollArea, Stack, Text, Tooltip, useComputedColorScheme, useMantineColorScheme } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { IconActivity, IconAlertCircle, IconDots, IconLogout, IconMoon, IconPlus, IconSparkles, IconSun, IconTrash } from "@tabler/icons-react";
import { useCallback, useMemo, useState } from "react";
import { useAgentClient } from "@/agent/AgentClientContext";
import { AgentAvatar } from "@/agents/AgentAvatar";
import { AgentPicker } from "@/agents/AgentPicker";
import { type AgentInfo, useAssistants } from "@/agents/useAssistants";
import { type ThreadSummary, useThreads } from "@/agents/useThreads";
import { useAuth } from "@/auth/AuthContext";
import { ChatView } from "@/chat/ChatView";
import { config } from "@/config";
import { defaultAgentPresentation } from "@/config/agents.config";
import { EventInspector } from "@/dev/EventInspector";
import { initials } from "@/lib/format";
import { useRoute } from "./useRoute";

const LAST_AGENT_KEY = "agent-workspace.lastAgent";

function readLastAgent(): string | null {
  try {
    return window.localStorage.getItem(LAST_AGENT_KEY);
  } catch {
    return null;
  }
}

function saveLastAgent(id: string) {
  try {
    window.localStorage.setItem(LAST_AGENT_KEY, id);
  } catch {
    // Storage unavailable (private mode): only the "Last used" badge is lost.
  }
}

export function App() {
  const { client, eventLog } = useAgentClient();
  const [route, go] = useRoute();
  const assistants = useAssistants(client);
  const threads = useThreads(client);
  const [navOpen, nav] = useDisclosure(false);
  const [inspectorOpen, inspector] = useDisclosure(false);
  const [lastAgentId, setLastAgentId] = useState(readLastAgent);
  const { user, signOut, mode } = useAuth();
  const { setColorScheme } = useMantineColorScheme();
  const scheme = useComputedColorScheme("light");

  const agentsById = useMemo(() => new Map((assistants.agents ?? []).map((a) => [a.id, a])), [assistants.agents]);
  const agentForThread = useCallback(
    (t: ThreadSummary): AgentInfo | undefined =>
      (t.assistantId ? agentsById.get(t.assistantId) : undefined) ??
      assistants.agents?.find((a) => a.graphId === t.graphId && a.isDefault),
    [agentsById, assistants.agents],
  );

  const startChat = (agent: AgentInfo) => {
    saveLastAgent(agent.id);
    setLastAgentId(agent.id);
    go.startChat(agent.id);
    nav.close();
  };

  const onThreadId = useCallback(
    (threadId: string) => {
      go.threadCreated(threadId);
      threads.refresh();
    },
    [go, threads],
  );

  const currentAgent = route.agentId ? agentsById.get(route.agentId) : undefined;

  let main: React.ReactNode;
  if (!route.agentId) {
    main = (
      <ScrollArea h="100%">
        <AgentPicker agents={assistants.agents} loading={assistants.loading} error={assistants.error}
          onRetry={assistants.reload} onSelect={startChat} lastUsedId={lastAgentId} />
      </ScrollArea>
    );
  } else if (currentAgent) {
    main = (
      <ChatView key={route.session} agent={currentAgent} threadId={route.threadId} onThreadId={onThreadId}
        onSwitchAgent={go.chooseAgent} onSettled={threads.refresh} />
    );
  } else if (assistants.loading) {
    main = (
      <Center h="100%">
        <Loader aria-label="Loading agents" />
      </Center>
    );
  } else {
    main = (
      <Center h="100%" p="md">
        <Alert color="orange" variant="light" icon={<IconAlertCircle size={18} />} title="This agent isn't available" maw={480}>
          <Stack gap="xs" align="flex-start">
            <Text size="sm">
              {assistants.error?.message ?? "It may have been removed, or your account doesn't have access to it."}
            </Text>
            <Button size="xs" variant="light" onClick={go.chooseAgent}>
              Choose another agent
            </Button>
          </Stack>
        </Alert>
      </Center>
    );
  }

  return (
    <AppShell header={{ height: 52 }} navbar={{ width: 280, breakpoint: "sm", collapsed: { mobile: !navOpen } }} padding={0}>
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between" wrap="nowrap">
          <Group gap="sm" wrap="nowrap">
            <Burger opened={navOpen} onClick={nav.toggle} hiddenFrom="sm" size="sm" aria-label="Toggle conversations" />
            <IconSparkles size={20} color="var(--mantine-primary-color-filled)" />
            <Text fw={700}>Agent Workspace</Text>
          </Group>
          <Group gap={6} wrap="nowrap">
            {config.showEventInspector && (
              <Tooltip label="Agent Server event inspector">
                <ActionIcon variant="subtle" color="gray" onClick={inspector.open} aria-label="Open event inspector">
                  <IconActivity size={18} />
                </ActionIcon>
              </Tooltip>
            )}
            <Tooltip label={scheme === "dark" ? "Light mode" : "Dark mode"}>
              <ActionIcon variant="subtle" color="gray" aria-label="Toggle color scheme"
                onClick={() => setColorScheme(scheme === "dark" ? "light" : "dark")}>
                {scheme === "dark" ? <IconSun size={18} /> : <IconMoon size={18} />}
              </ActionIcon>
            </Tooltip>
            <Menu position="bottom-end" withArrow>
              <Menu.Target>
                <ActionIcon variant="transparent" radius="xl" size="lg" aria-label="Account">
                  <Avatar size={30} radius="xl" color="blue">
                    {initials(user.name)}
                  </Avatar>
                </ActionIcon>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Label>
                  <Text size="sm" fw={600} c="var(--mantine-color-text)">
                    {user.name}
                  </Text>
                  {user.username && <Text size="xs">{user.username}</Text>}
                </Menu.Label>
                {mode === "msal" && (
                  <Menu.Item leftSection={<IconLogout size={16} />} onClick={signOut}>
                    Sign out
                  </Menu.Item>
                )}
              </Menu.Dropdown>
            </Menu>
          </Group>
        </Group>
      </AppShell.Header>

      <AppShell.Navbar p="sm">
        <Stack gap="sm" h="100%">
          <Button leftSection={<IconPlus size={16} />} variant="light" fullWidth
            onClick={() => {
              go.chooseAgent();
              nav.close();
            }}>
            New chat
          </Button>
          <Text size="xs" c="dimmed" fw={600} tt="uppercase" px={4}>
            Recent
          </Text>
          <ScrollArea style={{ flex: 1 }}>
            <Stack gap={2}>
              {threads.error && (
                <Text size="sm" c="red" px={4}>
                  Couldn't load conversations.
                </Text>
              )}
              {!threads.error && threads.threads.length === 0 && (
                <Text size="sm" c="dimmed" px={4}>
                  No conversations yet.
                </Text>
              )}
              {threads.threads.map((t) => {
                const agent = agentForThread(t);
                return (
                  <ThreadLink key={t.id} thread={t} agent={agent} active={t.id === route.threadId}
                    onOpen={() => {
                      if (!agent) return;
                      go.openThread(agent.id, t.id);
                      nav.close();
                    }}
                    onDelete={() => {
                      void threads.remove(t.id);
                      if (t.id === route.threadId) go.chooseAgent();
                    }} />
                );
              })}
            </Stack>
          </ScrollArea>
        </Stack>
      </AppShell.Navbar>

      <AppShell.Main h="100dvh" style={{ display: "flex", flexDirection: "column" }}>
        <Box style={{ flex: 1, minHeight: 0 }}>{main}</Box>
      </AppShell.Main>
      {config.showEventInspector && <EventInspector log={eventLog} opened={inspectorOpen} onClose={inspector.close} />}
    </AppShell>
  );
}

function ThreadLink({ thread, agent, active, onOpen, onDelete }: {
  thread: ThreadSummary;
  agent?: AgentInfo;
  active: boolean;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const waiting = thread.status === "interrupted";
  return (
    <NavLink
      active={active}
      onClick={onOpen}
      disabled={!agent}
      label={thread.title || "Untitled conversation"}
      description={
        <Group gap={4} wrap="nowrap" component="span">
          <Text span size="xs" c="dimmed" truncate>
            {agent?.name ?? thread.graphId ?? "Unknown agent"}
          </Text>
          {waiting && (
            <Text span size="xs" c="orange" style={{ flexShrink: 0 }}>
              · needs you
            </Text>
          )}
        </Group>
      }
      leftSection={<AgentAvatar agent={agent ?? defaultAgentPresentation} size={26} />}
      styles={{ label: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }}
      rightSection={
        <Menu position="bottom-end" withinPortal>
          <Menu.Target>
            <ActionIcon size="sm" variant="subtle" color="gray" aria-label="Conversation actions"
              onClick={(e) => e.stopPropagation()}>
              <IconDots size={14} />
            </ActionIcon>
          </Menu.Target>
          <Menu.Dropdown onClick={(e) => e.stopPropagation()}>
            <Menu.Item color="red" leftSection={<IconTrash size={14} />} onClick={onDelete}>
              Delete conversation
            </Menu.Item>
          </Menu.Dropdown>
        </Menu>
      }
    />
  );
}
