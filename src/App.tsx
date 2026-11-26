import { ActionIcon, Alert, AppShell, Avatar, Box, Burger, Button, Center, Group, Loader, Menu, Modal, ScrollArea, Stack, Text, Tooltip, useComputedColorScheme, useMantineColorScheme } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { IconActivity, IconAlertCircle, IconLogout, IconMoon, IconSun } from "@tabler/icons-react";
import { useCallback, useMemo, useState } from "react";
import { useAgentClient } from "@/agent/AgentClientContext";
import { AgentPicker } from "@/agents/AgentPicker";
import { BrandMark } from "@/brand/BrandMark";
import { type AgentInfo, useAssistants } from "@/agents/useAssistants";
import { type ThreadSummary, useThreads } from "@/agents/useThreads";
import { useAuth } from "@/auth/AuthContext";
import { ChatView } from "@/chat/ChatView";
import { config } from "@/config";
import { EventInspector } from "@/dev/EventInspector";
import { initials } from "@/lib/format";
import { DeleteProjectModal, ProjectNameModal } from "@/projects/ProjectDialogs";
import { ProjectPage } from "@/projects/ProjectPage";
import { useProjects } from "@/projects/useProjects";
import type { Project } from "@/schemas/project";
import type { ProjectActions } from "@/sidebar/ProjectSection";
import { Sidebar, type ThreadActions, type ThreadRowContext } from "@/sidebar/Sidebar";
import { groupSidebar } from "@/sidebar/sidebarGroups";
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

/** The project dialog that is open, if any. */
type Dialog =
  | { kind: "create"; moveThread?: ThreadSummary }
  | { kind: "rename"; project: Project }
  | { kind: "delete"; project: Project }
  | { kind: "newChat"; project: Project };

export function App() {
  const { client, eventLog } = useAgentClient();
  const [route, go] = useRoute();
  const { user, signOut, getAccessToken } = useAuth();
  const assistants = useAssistants(client);
  const projects = useProjects(getAccessToken);
  const projectThreadIds = useMemo(() => projects.projects.flatMap((p) => p.threadIds), [projects.projects]);
  const threads = useThreads(client, projectThreadIds);
  const groups = useMemo(
    () => groupSidebar(threads.threads, projects.projects, config.threadListLimit),
    [threads.threads, projects.projects],
  );
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [navOpen, nav] = useDisclosure(false);
  const [inspectorOpen, inspector] = useDisclosure(false);
  const [lastAgentId, setLastAgentId] = useState(readLastAgent);
  const { setColorScheme } = useMantineColorScheme();
  const scheme = useComputedColorScheme("light");

  const agentsById = useMemo(() => new Map((assistants.agents ?? []).map((a) => [a.id, a])), [assistants.agents]);
  const agentForThread = useCallback(
    (t: ThreadSummary): AgentInfo | undefined =>
      (t.assistantId ? agentsById.get(t.assistantId) : undefined) ??
      assistants.agents?.find((a) => a.graphId === t.graphId && a.isDefault),
    [agentsById, assistants.agents],
  );

  const startChat = (agent: AgentInfo, projectId?: string | null) => {
    saveLastAgent(agent.id);
    setLastAgentId(agent.id);
    go.startChat(agent.id, projectId);
    nav.close();
  };

  const { moveThread } = projects;
  const onThreadId = useCallback(
    (threadId: string) => {
      go.threadCreated(threadId);
      // A new chat started inside a project is filed there as soon as the server creates it.
      if (route.projectId) void moveThread(threadId, route.projectId);
      threads.refresh();
    },
    [go, threads, route.projectId, moveThread],
  );

  // The project being looked at: its page, the project of the open chat, or of the new chat.
  const chatProject = route.agentId
    ? (projects.projectOf(route.threadId) ?? projects.projects.find((p) => p.id === route.projectId))
    : undefined;
  const pageProject = !route.agentId && route.projectId ? groups.projects.find((g) => g.project.id === route.projectId) : undefined;
  const activeProjectId = route.agentId ? (chatProject?.id ?? null) : route.projectId;

  const threadActions: ThreadActions = {
    open: (thread) => {
      const agent = agentForThread(thread);
      if (!agent) return;
      go.openThread(agent.id, thread.id);
      nav.close();
    },
    remove: (thread) => {
      const filed = projects.projectOf(thread.id);
      void threads.remove(thread.id);
      // Drop the link too, so the project's count stays right.
      if (filed) void moveThread(thread.id, null);
      if (thread.id === route.threadId) go.chooseAgent();
    },
    move: (thread, projectId) => void moveThread(thread.id, projectId),
    newProjectFor: (thread) => setDialog({ kind: "create", moveThread: thread }),
  };

  const projectActions: ProjectActions = {
    newProject: () => setDialog({ kind: "create" }),
    openProject: (project) => {
      go.openProject(project.id);
      nav.close();
    },
    newChatIn: (project) => setDialog({ kind: "newChat", project }),
    renameProject: (project) => setDialog({ kind: "rename", project }),
    deleteProject: (project) => setDialog({ kind: "delete", project }),
  };

  const rowContext: ThreadRowContext = {
    projects: projects.projects,
    projectOf: projects.projectOf,
    agentForThread,
    activeThreadId: route.threadId,
    actions: threadActions,
  };

  const currentAgent = route.agentId ? agentsById.get(route.agentId) : undefined;

  let main: React.ReactNode;
  if (!route.agentId && pageProject) {
    const { project } = pageProject;
    main = (
      <ProjectPage key={project.id} project={project} threads={pageProject.threads} {...rowContext}
        onNewChat={() => projectActions.newChatIn(project)}
        onRename={() => projectActions.renameProject(project)}
        onDelete={() => projectActions.deleteProject(project)} />
    );
  } else if (!route.agentId && route.projectId) {
    main = projects.loading ? (
      <Center h="100%">
        <Loader aria-label="Loading projects" />
      </Center>
    ) : (
      <Center h="100%" p="md">
        <Alert color="orange" variant="light" icon={<IconAlertCircle size={18} />} title="This project isn't available" maw={480}>
          <Stack gap="xs" align="flex-start">
            <Text size="sm">{projects.error ?? "It may have been deleted."}</Text>
            <Button size="xs" variant="light" onClick={go.chooseAgent}>
              Start a new chat
            </Button>
          </Stack>
        </Alert>
      </Center>
    );
  } else if (!route.agentId) {
    main = (
      <ScrollArea h="100%">
        <AgentPicker agents={assistants.agents} loading={assistants.loading} error={assistants.error}
          onRetry={assistants.reload} onSelect={(agent) => startChat(agent)} lastUsedId={lastAgentId} />
      </ScrollArea>
    );
  } else if (currentAgent) {
    main = (
      <ChatView key={route.session} agent={currentAgent} threadId={route.threadId} onThreadId={onThreadId}
        onSwitchAgent={go.chooseAgent} onSettled={threads.refresh}
        project={chatProject} onOpenProject={chatProject ? () => go.openProject(chatProject.id) : undefined} />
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

  const closeDialog = () => setDialog(null);
  const deleting = dialog?.kind === "delete" ? dialog.project : null;

  return (
    <AppShell header={{ height: 52 }} navbar={{ width: 280, breakpoint: "sm", collapsed: { mobile: !navOpen } }} padding={0}>
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between" wrap="nowrap">
          <Group gap="sm" wrap="nowrap">
            <Burger opened={navOpen} onClick={nav.toggle} hiddenFrom="sm" size="sm" aria-label="Toggle conversations" />
            <BrandMark size={28} />
            <Text fw={700} size="md">
              Agent Workspace
            </Text>
          </Group>
          <Group gap={6} wrap="nowrap">
            {config.debugTools && (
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
                  <Avatar size={30} radius="xl" color="red">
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
                <Menu.Item leftSection={<IconLogout size={16} />} onClick={signOut}>
                  Sign out
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </Group>
        </Group>
      </AppShell.Header>

      <AppShell.Navbar p="sm">
        <Sidebar
          {...rowContext}
          groups={groups}
          projectsLoading={projects.loading}
          projectsError={projects.error}
          onRetryProjects={projects.refresh}
          actionError={projects.actionError}
          onDismissActionError={projects.clearActionError}
          threadsError={threads.error}
          activeProjectId={activeProjectId}
          projectPageOpen={!!pageProject}
          onNewChat={() => {
            go.chooseAgent();
            nav.close();
          }}
          projectActions={projectActions}
        />
      </AppShell.Navbar>

      <AppShell.Main h="100dvh" style={{ display: "flex", flexDirection: "column", background: "var(--app-canvas)" }}>
        <Box style={{ flex: 1, minHeight: 0 }}>{main}</Box>
      </AppShell.Main>

      <ProjectNameModal
        opened={dialog?.kind === "create"}
        title="New project"
        submitLabel="Create"
        onClose={closeDialog}
        onSubmit={async (name) => {
          const moving = dialog?.kind === "create" ? dialog.moveThread : undefined;
          const project = await projects.create(name);
          setDialog(null);
          if (moving) void moveThread(moving.id, project.id);
          else projectActions.openProject(project);
        }}
      />
      <ProjectNameModal
        opened={dialog?.kind === "rename"}
        title="Rename project"
        submitLabel="Rename"
        initialName={dialog?.kind === "rename" ? dialog.project.name : ""}
        onClose={closeDialog}
        onSubmit={async (name) => {
          if (dialog?.kind !== "rename") return;
          await projects.rename(dialog.project.id, name);
          setDialog(null);
        }}
      />
      <DeleteProjectModal
        project={deleting}
        chatCount={groups.projects.find((g) => g.project.id === deleting?.id)?.threads.length ?? 0}
        onClose={closeDialog}
        onConfirm={() => {
          if (!deleting) return;
          setDialog(null);
          void projects.remove(deleting.id);
          if (!route.agentId && route.projectId === deleting.id) go.chooseAgent();
        }}
      />
      <Modal opened={dialog?.kind === "newChat"} onClose={closeDialog} size="xl"
        title={dialog?.kind === "newChat" ? `New chat in ${dialog.project.name}` : undefined}>
        <AgentPicker agents={assistants.agents} loading={assistants.loading} error={assistants.error}
          onRetry={assistants.reload} lastUsedId={lastAgentId}
          onSelect={(agent) => {
            const projectId = dialog?.kind === "newChat" ? dialog.project.id : null;
            setDialog(null);
            startChat(agent, projectId);
          }} />
      </Modal>

      {config.debugTools && <EventInspector log={eventLog} opened={inspectorOpen} onClose={inspector.close} />}
    </AppShell>
  );
}
