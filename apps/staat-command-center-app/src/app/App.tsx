import { ActionIcon, Alert, AppShell, Box, Burger, Button, Center, Group, Loader, Modal, ScrollArea, Stack, Text, Tooltip } from "@mantine/core";
import { useDisclosure, useMediaQuery } from "@mantine/hooks";
import { IconAlertCircle, IconLayoutSidebarLeftExpand } from "@tabler/icons-react";
import { Suspense, lazy, useCallback, useMemo, useState } from "react";
import type { ProjectActions } from "@/app/sidebar/ProjectSection";
import { Sidebar } from "@/app/sidebar/Sidebar";
import { SidebarFoot } from "@/app/sidebar/SidebarFoot";
import { groupSidebar } from "@/app/sidebar/sidebarGroups";
import { useAuth } from "@/auth/AuthContext";
import { config } from "@/config";
import { AgentPicker } from "@/features/agents/AgentPicker";
import type { M365Agent } from "@/features/agents/m365AgentsApi";
import { type AgentInfo, useAssistants } from "@/features/agents/useAssistants";
import { useM365Agents } from "@/features/agents/useM365Agents";
import { emptyCatalogRoute } from "@/features/catalog/catalogRoute";
import { emptySkillsRoute } from "@/features/skills/skillsRoute";
import { useCatalogAccess } from "@/features/catalog/useCatalog";
import { type ChatM365Agent, ChatView } from "@/features/chat/ChatView";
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
import classes from "./App.module.css";
import { type LiveChat, useLiveChats } from "./liveChats";
import { useRoute } from "./useRoute";

// Loaded when first opened, so the chat does not carry them. The catalog pages are for catalog admins.
const AgentsPage = lazy(() => import("@/features/agents/AgentsPage").then((m) => ({ default: m.AgentsPage })));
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
  // Asked at start: Work IQ can take a minute, and My Agents and the Microsoft 365 chats need the list.
  const m365 = useM365Agents();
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
  const live = useLiveChats(route);
  // Where the chat window is: over the page, beside it, or (no room beside it) a bar under it.
  const roomBeside = useMediaQuery("(min-width: 48em)", true, { getInitialValueInEffect: false });
  const chatView = !route.agentId ? null : route.chatView === "full" ? "full" : roomBeside ? "side" : "bar";
  const pageShown = chatView !== "full";

  // The assistant that relays chats to Microsoft 365 agents; it opens chats even when the choosers don't offer it.
  const relay = assistants.relay;
  const agentsById = useMemo(
    () => new Map([...(assistants.agents ?? []), ...(relay ? [relay] : [])].map((a) => [a.id, a])),
    [assistants.agents, relay],
  );
  const m365Name = useCallback((id: string) => m365.data?.find((a) => a.id === id)?.name, [m365.data]);
  const agentForThread = useCallback(
    (t: ThreadSummary): AgentInfo | undefined => {
      const agent = (t.assistantId ? agentsById.get(t.assistantId) : undefined) ??
        assistants.agents?.find((a) => a.graphId === t.graphId && a.isDefault);
      // A Microsoft 365 chat's row shows that agent's name, not the relay's.
      const name = t.m365AgentId && (t.m365AgentName ?? m365Name(t.m365AgentId));
      return agent && name ? { ...agent, name } : agent;
    },
    [agentsById, assistants.agents, m365Name],
  );

  const startChat = (agent: AgentInfo, projectId?: string | null) => {
    saveLastAgent(agent.id);
    setLastAgentId(agent.id);
    go.startChat(agent.id, projectId);
    nav.close();
  };

  const startM365Chat = (m365Agent: M365Agent) => {
    if (!relay) return;
    go.startChat(relay.id, null, m365Agent.id);
    nav.close();
  };

  // "New chat" in a chat's "@" chooser: a chat with that Microsoft 365 agent, whose message box starts
  // with the text typed so far. The text belongs to the new chat's session.
  const [draft, setDraft] = useState<{ session: number; text: string } | null>(null);
  const goStartChat = go.startChat;
  const newM365Chat = useCallback((m365Agent: M365Agent, text: string) => {
    if (!relay) return;
    const session = goStartChat(relay.id, null, m365Agent.id);
    if (session !== null) setDraft({ session, text });
  }, [relay, goStartChat]);
  // A Microsoft 365 chat's agent: the thread's own (so a link without m365= still works), else the URL's.
  // Its details come from the list, else the name the thread keeps; none while the list loads or failed.
  const m365AgentOf = (chat: LiveChat): ChatM365Agent | undefined => {
    const thread = chat.threadId ? threads.threads.find((t) => t.id === chat.threadId) : undefined;
    const id = thread?.m365AgentId ?? chat.m365AgentId;
    if (!id) return undefined;
    return m365.data?.find((a) => a.id === id) ?? { id, name: thread?.m365AgentName };
  };

  const { moveThread } = projects;
  // Everything it needs comes from the chat itself: it may be in the background by now.
  const onThreadId = (chat: LiveChat, threadId: string) => {
    live.setThread(chat.session, threadId);
    go.threadCreated(threadId, chat.session);
    // A new chat started inside a project is filed there as soon as the server creates it.
    if (chat.projectId) moveThread(threadId, chat.projectId);
    threads.refresh();
  };

  // A chat's project: the one it is filed in, or the one a new chat will be filed in.
  const projectOfChat = (chat: LiveChat) =>
    projects.projectOf(chat.threadId) ?? (chat.threadId ? undefined : projects.projects.find((p) => p.id === chat.projectId));
  const pageProject = route.projectId ? groups.projects.find((g) => g.project.id === route.projectId) : undefined;
  // The project being looked at: its page, or the project of the chat that covers the page.
  const activeProjectId = pageShown ? route.projectId : ((live.active && projectOfChat(live.active)?.id) ?? null);

  const threadActions: ThreadActions = {
    open: (thread) => {
      const agent = agentForThread(thread);
      if (!agent) return;
      go.openThread(agent.id, thread.id, thread.m365AgentId);
      nav.close();
    },
    remove: (thread) => {
      const filed = projects.projectOf(thread.id);
      threads.remove(thread.id);
      // Drop the link too, so the project's count stays right.
      if (filed) moveThread(thread.id, null);
      live.forget(thread.id);
      if (thread.id === route.threadId) go.closeChat();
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
    busyThreadIds: live.busyThreadIds,
    actions: threadActions,
  };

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
      <Alert color="orange" variant="light" icon={<IconAlertCircle size={18} />} title={route.skills ? "Skills aren't available" : route.prompts ? "Agent prompts aren't available" : route.catalog?.kind === "apps" ? "The App catalog isn't available" : "The tool catalog isn't available"} maw={520}>
        <Stack gap="xs" align="flex-start">
          <Text size="sm">{catalogAccess.error.message}</Text>
          <Button size="xs" variant="light" onClick={() => void catalogAccess.refetch()}>
            Try again
          </Button>
        </Stack>
      </Alert>
    </Center>
  );

  // The page: My Agents, one of the catalog pages, a project's page, or Home (the agent chooser).
  let page: React.ReactNode;
  if (route.agents) {
    page = (
      <Suspense fallback={catalogPending}>
        <AgentsPage route={route.agents} go={go.openAgents} ours={assistants} lastUsedId={lastAgentId}
          onStartChat={(agent) => startChat(agent)} onStartM365Chat={relay ? startM365Chat : undefined} />
      </Suspense>
    );
  } else if (route.skills) {
    page = catalogAccess.isPending ? catalogPending : catalogAccess.error ? catalogUnavailable : (
      <Suspense fallback={catalogPending}>
        <SkillsPage route={route.skills} go={go.openSkills} canEdit={catalogAccess.data.canEdit}
          readOnlyReason={catalogAccess.data.reason || "You may not edit skills."} />
      </Suspense>
    );
  } else if (route.prompts) {
    page = catalogAccess.isPending ? catalogPending : catalogAccess.error ? catalogUnavailable : (
      <Suspense fallback={catalogPending}>
        <PromptsPage route={route.prompts} go={go.openPrompts} canEdit={catalogAccess.data.canEdit}
          readOnlyReason={catalogAccess.data.reason || "You may not edit prompt templates."} agents={promptAgents} />
      </Suspense>
    );
  } else if (route.catalog) {
    page = catalogAccess.isPending ? (
      <Center h="100%">
        <Loader aria-label="Loading the tool catalog" />
      </Center>
    ) : catalogAccess.error ? catalogUnavailable : (
      <Suspense fallback={<Center h="100%"><Loader aria-label="Loading the tool catalog" /></Center>}>
        <CatalogPage route={route.catalog} go={go.openCatalog} canEdit={catalogAccess.data.canEdit}
          openSkill={(name) => go.openSkills({ ...emptySkillsRoute(), name })} />
      </Suspense>
    );
  } else if (pageProject) {
    const { project } = pageProject;
    page = (
      <ProjectPage key={project.id} project={project} threads={pageProject.threads} {...rowContext}
        onNewChat={() => projectActions.newChatIn(project)}
        onRename={() => projectActions.renameProject(project)}
        onDelete={() => projectActions.deleteProject(project)} />
    );
  } else if (route.projectId) {
    page = projects.loading ? (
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
  } else {
    page = (
      <ScrollArea h="100%">
        <AgentPicker agents={assistants.agents} loading={assistants.loading} error={assistants.error}
          onRetry={assistants.reload} onSelect={(agent) => startChat(agent)} lastUsedId={lastAgentId} />
      </ScrollArea>
    );
  }

  // The chat window: the open chat, and (hidden) the chats still answering in the background.
  // Each keeps its place in this list, so moving the window or changing the page never remounts it.
  const chatWindow = (
    <>
      {live.chats.map((chat) => {
        const agent = agentsById.get(chat.agentId);
        const project = projectOfChat(chat);
        return agent && (
          <ChatView key={chat.session} agent={agent} m365Agent={m365AgentOf(chat)} threadId={chat.threadId} onThreadId={(threadId) => onThreadId(chat, threadId)}
            onNewM365Chat={relay && config.m365Agents.enabled ? newM365Chat : undefined} askM365Here={agent.id === relay?.id}
            draft={draft?.session === chat.session ? draft.text : undefined}
            view={chatView ?? "full"} hidden={chat !== live.active}
            onToggleView={() => go.setChatView(pageShown ? "full" : "side")} onClose={go.closeChat}
            onRunningChange={(running) => live.setRunning(chat.session, running)}
            onSwitchAgent={chat.m365AgentId ? () => go.openAgents({ source: "m365" }) : go.chooseAgent} onSettled={threads.refresh}
            project={project} onOpenProject={project ? () => go.openProject(project.id) : undefined} />
        );
      })}
      {live.active && !agentsById.has(live.active.agentId) && (assistants.loading ? (
        <Center h="100%">
          <Loader aria-label="Loading agents" />
        </Center>
      ) : (
        <Center h="100%" p="md">
          <Alert color="orange" variant="light" icon={<IconAlertCircle size={18} />} title="This agent isn't available" maw={480}>
            <Stack gap="xs" align="flex-start">
              <Text size="sm">
                {assistants.error?.message ?? "It may have been removed, or your account doesn't have access to it."}
              </Text>
              <Button size="xs" variant="light" onClick={go.closeChat}>
                Close the chat
              </Button>
            </Stack>
          </Alert>
        </Center>
      ))}
    </>
  );

  // A link to the page that is under the chat shows that page as it was left; else it opens the place.
  // The Tool catalog (tools, backends) and the App catalog (apps) are one page with two sidebar links.
  const appCatalogOpen = route.catalog?.kind === "apps";
  const toolCatalogOpen = !!route.catalog && !appCatalogOpen;
  const openPage = (under: boolean, open: () => void) => {
    if (under && !pageShown) go.setChatView("side");
    else open();
    nav.close();
  };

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
          projectPageOpen={pageShown && !!pageProject}
          newChatOpen={pageShown && !route.projectId && !route.agents && !route.catalog && !route.skills && !route.prompts}
          onNewChat={() => {
            go.chooseAgent();
            nav.close();
          }}
          projectActions={projectActions}
          agents={{
            open: pageShown && route.agents !== null,
            onOpen: () => openPage(route.agents !== null, () => go.openAgents()),
          }}
          catalog={catalogAccess.data ? {
            open: pageShown && toolCatalogOpen,
            onOpen: () => openPage(toolCatalogOpen, () => go.openCatalog(emptyCatalogRoute(toolCatalogOpen ? route.catalog!.kind : "tools"))),
          } : undefined}
          apps={catalogAccess.data ? {
            open: pageShown && appCatalogOpen,
            onOpen: () => openPage(appCatalogOpen, () => go.openCatalog(emptyCatalogRoute("apps"))),
          } : undefined}
          skills={{
            open: pageShown && route.skills !== null,
            onOpen: () => openPage(route.skills !== null, () => go.openSkills()),
          }}
          prompts={{
            open: pageShown && route.prompts !== null,
            onOpen: () => openPage(route.prompts !== null, () => go.openPrompts()),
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
          <Box className={classes.stage} data-chat={chatView ?? "none"}>
            <Box className={classes.page}>{page}</Box>
            <Box className={classes.chat} component="section" aria-label="Chat">{chatWindow}</Box>
          </Box>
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
          if (route.projectId === deleting.id) go.closePage();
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
