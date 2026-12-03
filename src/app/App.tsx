import { ActionIcon, Alert, AppShell, Box, Burger, Button, Center, Group, Loader, Modal, ScrollArea, Stack, Text, Tooltip } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { IconAlertCircle, IconLayoutSidebarLeftExpand } from "@tabler/icons-react";
import { Suspense, lazy, useCallback, useMemo, useState } from "react";
import type { ProjectActions } from "@/app/sidebar/ProjectSection";
import { Sidebar } from "@/app/sidebar/Sidebar";
import { SidebarFoot } from "@/app/sidebar/SidebarFoot";
import { groupSidebar } from "@/app/sidebar/sidebarGroups";
import { useAuth } from "@/auth/AuthContext";
import { config } from "@/config";
import { AgentPicker } from "@/features/agents/AgentPicker";
import { type AgentInfo, useAssistants } from "@/features/agents/useAssistants";
import { emptyCatalogRoute } from "@/features/catalog/catalogRoute";
import { emptySkillsRoute } from "@/features/skills/skillsRoute";
import { useCatalogAccess } from "@/features/catalog/useCatalog";
import { ChatView } from "@/features/chat/ChatView";
import { EventInspector } from "@/features/event-inspector/EventInspector";
import { DeleteProjectModal, ProjectNameModal } from "@/features/projects/ProjectDialogs";
import { ProjectPage } from "@/features/projects/ProjectPage";
import type { Project } from "@/features/projects/projectSchema";
import { useProjects } from "@/features/projects/useProjects";
import type { ThreadActions, ThreadRowContext } from "@/features/threads/threadRow";
import { type ThreadSummary, useThreads } from "@/features/threads/useThreads";
import { useAgentClient } from "@/lib/agent-server/AgentClientContext";
import { BrandMark } from "@/ui/BrandMark";
import { Toaster } from "@/ui/toast";
import { useRoute } from "./useRoute";

// Catalog admins only: loaded when first opened, so the chat does not carry it.
const CatalogPage = lazy(() => import("@/features/catalog/CatalogPage").then((m) => ({ default: m.CatalogPage })));
const PromptsPage = lazy(() => import("@/features/prompts/PromptsPage").then((m) => ({ default: m.PromptsPage })));
const SkillsPage = lazy(() => import("@/features/skills/SkillsPage").then((m) => ({ default: m.SkillsPage })));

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
  const { user, signOut, getApiToken } = useAuth();
  const assistants = useAssistants(client);
  const projects = useProjects(getApiToken);
  const catalogAccess = useCatalogAccess();
  const projectThreadIds = useMemo(() => projects.projects.flatMap((p) => p.threadIds), [projects.projects]);
  const threads = useThreads(client, projectThreadIds);
  const groups = useMemo(
    () => groupSidebar(threads.threads, projects.projects, config.threadListLimit),
    [threads.threads, projects.projects],
  );
  const [dialog, setDialog] = useState<Dialog | null>(null);
  // navOpen: the sidebar on a phone (a drawer); desktopNav: shown or hidden on wider screens.
  const [navOpen, nav] = useDisclosure(false);
  const [desktopNav, desktopNavToggle] = useDisclosure(true);
  const [inspectorOpen, inspector] = useDisclosure(false);
  const [lastAgentId, setLastAgentId] = useState(readLastAgent);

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
      if (route.projectId) moveThread(threadId, route.projectId);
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
      threads.remove(thread.id);
      // Drop the link too, so the project's count stays right.
      if (filed) moveThread(thread.id, null);
      if (thread.id === route.threadId) go.chooseAgent();
    },
    move: (thread, projectId) => moveThread(thread.id, projectId),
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
  // The agents by the id each sends to our API (two assistants of one graph send the same).
  const promptAgents = useMemo(() => assistants.agents?.flatMap((a) => (a.skillsAgentId ? [{ id: a.skillsAgentId, name: a.name }] : [])), [assistants.agents]);

  // The Skills and Agent prompts pages share the tool catalog's edit rights, loading and error states.
  const catalogPending = (
    <Center h="100%">
      <Loader aria-label="Loading" />
    </Center>
  );
  const catalogUnavailable = catalogAccess.error && (
    <Center h="100%" p="md">
      <Alert color="orange" variant="light" icon={<IconAlertCircle size={18} />} title={route.skills ? "Skills aren't available" : route.prompts ? "Agent prompts aren't available" : "The tool catalog isn't available"} maw={520}>
        <Stack gap="xs" align="flex-start">
          <Text size="sm">{catalogAccess.error.message}</Text>
          <Button size="xs" variant="light" onClick={() => void catalogAccess.refetch()}>
            Try again
          </Button>
        </Stack>
      </Alert>
    </Center>
  );

  let main: React.ReactNode;
  if (route.skills) {
    main = catalogAccess.isPending ? catalogPending : catalogAccess.error ? catalogUnavailable : (
      <Suspense fallback={catalogPending}>
        <SkillsPage route={route.skills} go={go.openSkills} canEdit={catalogAccess.data.canEdit}
          readOnlyReason={catalogAccess.data.reason || "You may not edit skills."} />
      </Suspense>
    );
  } else if (route.prompts) {
    main = catalogAccess.isPending ? catalogPending : catalogAccess.error ? catalogUnavailable : (
      <Suspense fallback={catalogPending}>
        <PromptsPage route={route.prompts} go={go.openPrompts} canEdit={catalogAccess.data.canEdit}
          readOnlyReason={catalogAccess.data.reason || "You may not edit prompt templates."} agents={promptAgents} />
      </Suspense>
    );
  } else if (route.catalog) {
    main = catalogAccess.isPending ? (
      <Center h="100%">
        <Loader aria-label="Loading the tool catalog" />
      </Center>
    ) : catalogAccess.error ? catalogUnavailable : (
      <Suspense fallback={<Center h="100%"><Loader aria-label="Loading the tool catalog" /></Center>}>
        <CatalogPage route={route.catalog} go={go.openCatalog} canEdit={catalogAccess.data.canEdit}
          openSkill={(name) => go.openSkills({ ...emptySkillsRoute(), name })} />
      </Suspense>
    );
  } else if (!route.agentId && pageProject) {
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
    <AppShell header={{ height: { base: 48, sm: 0 } }} padding={0}
      navbar={{ width: 280, breakpoint: "sm", collapsed: { mobile: !navOpen, desktop: !desktopNav } }}>
      {/* Phones only: the sidebar is a drawer there, opened from this bar. */}
      <AppShell.Header hiddenFrom="sm">
        <Group h="100%" px="md" gap="sm" wrap="nowrap">
          <Burger opened={navOpen} onClick={nav.toggle} size="sm" aria-label="Toggle navigation" />
          <BrandMark size={24} />
          <Text fw={400} size="md">Agent Workspace</Text>
        </Group>
      </AppShell.Header>

      <AppShell.Navbar>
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
          newChatOpen={!route.agentId && !route.projectId && !route.catalog && !route.skills && !route.prompts}
          onNewChat={() => {
            go.chooseAgent();
            nav.close();
          }}
          projectActions={projectActions}
          catalog={catalogAccess.data ? {
            open: !!route.catalog,
            onOpen: () => {
              go.openCatalog(emptyCatalogRoute(route.catalog?.kind ?? "tools"));
              nav.close();
            },
          } : undefined}
          skills={{
            open: route.skills !== null,
            onOpen: () => {
              go.openSkills();
              nav.close();
            },
          }}
          prompts={{
            open: route.prompts !== null,
            onOpen: () => {
              go.openPrompts();
              nav.close();
            },
          }}
          onHide={desktopNavToggle.close}
          foot={<SidebarFoot user={user} onSignOut={signOut} onOpenInspector={config.debugTools ? inspector.open : undefined} />}
        />
      </AppShell.Navbar>

      <AppShell.Main h="100dvh" style={{ display: "flex", flexDirection: "column", background: "var(--app-canvas)" }}>
        <Box style={{ flex: 1, minHeight: 0, display: "flex" }}>
          {/* With the sidebar hidden, a narrow rail keeps the way back in reach, beside the page. */}
          {!desktopNav && (
            <Box visibleFrom="sm" p={8} style={{ flexShrink: 0, borderRight: "1px solid var(--mantine-color-default-border)", background: "var(--mantine-color-body)" }}>
              <Tooltip label="Show sidebar" position="right">
                <ActionIcon variant="subtle" color="gray" onClick={desktopNavToggle.open} aria-label="Show sidebar">
                  <IconLayoutSidebarLeftExpand size={18} />
                </ActionIcon>
              </Tooltip>
            </Box>
          )}
          <Box style={{ flex: 1, minWidth: 0, minHeight: 0 }}>{main}</Box>
        </Box>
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
          if (moving) moveThread(moving.id, project.id);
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
          projects.remove(deleting.id);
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

      <Toaster />
      {config.debugTools && <EventInspector log={eventLog} opened={inspectorOpen} onClose={inspector.close} />}
    </AppShell>
  );
}
