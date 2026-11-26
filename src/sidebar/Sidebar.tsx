import { Alert, Button, ScrollArea, Stack, Text } from "@mantine/core";
import { IconAlertCircle, IconPlus } from "@tabler/icons-react";
import { useCallback, useEffect, useState } from "react";
import type { AgentInfo } from "@/agents/useAssistants";
import type { ThreadSummary } from "@/agents/useThreads";
import type { Project } from "@/schemas/project";
import { type ProjectActions, ProjectSection } from "./ProjectSection";
import type { SidebarGroups } from "./sidebarGroups";
import { ThreadLink } from "./ThreadLink";

/** What a chat's row can do; shared by the sidebar and the project page. */
export interface ThreadActions {
  open: (thread: ThreadSummary) => void;
  remove: (thread: ThreadSummary) => void;
  move: (thread: ThreadSummary, projectId: string | null) => void;
  /** Create a project and move the chat into it. */
  newProjectFor: (thread: ThreadSummary) => void;
}

export interface ThreadRowContext {
  projects: readonly Project[];
  projectOf: (threadId: string) => Project | undefined;
  agentForThread: (thread: ThreadSummary) => AgentInfo | undefined;
  activeThreadId: string | null;
  actions: ThreadActions;
}

/** A chat row wired to its actions (sidebar and project page). */
export function threadRow(thread: ThreadSummary, ctx: ThreadRowContext) {
  return (
    <ThreadLink
      key={thread.id}
      thread={thread}
      agent={ctx.agentForThread(thread)}
      active={thread.id === ctx.activeThreadId}
      project={ctx.projectOf(thread.id)}
      projects={ctx.projects}
      onOpen={() => ctx.actions.open(thread)}
      onDelete={() => ctx.actions.remove(thread)}
      onMove={(projectId) => ctx.actions.move(thread, projectId)}
      onNewProject={() => ctx.actions.newProjectFor(thread)}
    />
  );
}

interface SidebarProps extends ThreadRowContext {
  groups: SidebarGroups;
  projectsLoading: boolean;
  projectsError?: string;
  onRetryProjects: () => void;
  /** A move or delete the server refused. */
  actionError?: string;
  onDismissActionError: () => void;
  threadsError?: string;
  /** The project whose page is open, or that holds the open chat. */
  activeProjectId: string | null;
  projectPageOpen: boolean;
  onNewChat: () => void;
  projectActions: ProjectActions;
}

/** Copilot-style navigation: New chat, Projects (folders of chats), then Recent (chats in no project). */
export function Sidebar(props: SidebarProps) {
  const { groups, activeProjectId, projectPageOpen } = props;
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set(activeProjectId ? [activeProjectId] : []));

  // The project being looked at (its page or one of its chats) opens by itself.
  useEffect(() => {
    if (activeProjectId) setExpanded((prev) => (prev.has(activeProjectId) ? prev : new Set(prev).add(activeProjectId)));
  }, [activeProjectId]);

  const toggle = useCallback((projectId: string, open?: boolean) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (open ?? !prev.has(projectId)) next.add(projectId);
      else next.delete(projectId);
      return next;
    });
  }, []);

  return (
    <Stack gap="sm" h="100%">
      <Button leftSection={<IconPlus size={16} />} variant="light" fullWidth onClick={props.onNewChat}>
        New chat
      </Button>
      {props.actionError && (
        <Alert color="red" variant="light" icon={<IconAlertCircle size={16} />} p="xs" withCloseButton
          onClose={props.onDismissActionError} closeButtonLabel="Dismiss">
          <Text size="xs">{props.actionError}</Text>
        </Alert>
      )}
      <ScrollArea style={{ flex: 1 }}>
        <Stack gap="md">
          <ProjectSection
            groups={groups.projects}
            loading={props.projectsLoading}
            error={props.projectsError}
            onRetry={props.onRetryProjects}
            activeProjectId={activeProjectId}
            projectPageOpen={projectPageOpen}
            expanded={expanded}
            onToggle={toggle}
            renderThread={(group, index) => threadRow(group.threads[index], props)}
            actions={props.projectActions}
          />
          <Stack gap={2}>
            <Text size="xs" c="dimmed" fw={600} tt="uppercase" px={4}>
              Recent
            </Text>
            {props.threadsError && (
              <Text size="sm" c="red" px={4}>
                Couldn't load conversations.
              </Text>
            )}
            {!props.threadsError && groups.recent.length === 0 && (
              <Text size="sm" c="dimmed" px={4}>
                No conversations yet.
              </Text>
            )}
            {groups.recent.map((thread) => threadRow(thread, props))}
          </Stack>
        </Stack>
      </ScrollArea>
    </Stack>
  );
}
