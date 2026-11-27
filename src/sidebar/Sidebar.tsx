import { ActionIcon, Alert, Box, Group, NavLink, ScrollArea, Stack, Text, Tooltip } from "@mantine/core";
import { IconAlertCircle, IconCirclePlusFilled, IconLayoutSidebarLeftCollapse, IconPlugConnected, IconSparkles } from "@tabler/icons-react";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { BrandMark } from "@/brand/BrandMark";
import type { AgentInfo } from "@/agents/useAssistants";
import type { ThreadSummary } from "@/agents/useThreads";
import type { Project } from "@/schemas/project";
import { type ProjectActions, ProjectSection } from "./ProjectSection";
import type { SidebarGroups } from "./sidebarGroups";
import { ThreadLink } from "./ThreadLink";
import classes from "./sidebar.module.css";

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
  /** The new-chat page (the agent chooser) is open. */
  newChatOpen: boolean;
  projectActions: ProjectActions;
  /** The tool catalog entry; absent when the catalog is not available to this user. */
  catalog?: { open: boolean; onOpen: () => void };
  skills: { open: boolean; onOpen: () => void };
  /** Hides the sidebar (desktop); absent where it cannot be hidden. */
  onHide?: () => void;
  /** The signed-in user and app settings, at the bottom. */
  foot: ReactNode;
}

/**
 * Copilot-style navigation, top to bottom: the app name, the main places (New chat, Tool catalog,
 * Skills), Projects (folders of chats), Recent (chats in no project), and the user at the foot.
 */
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
    <Stack gap={0} h="100%">
      {/* On phones the top bar already shows the name. */}
      <Group justify="space-between" wrap="nowrap" px="sm" pt="sm" pb={6} visibleFrom="sm">
        <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
          <BrandMark size={26} />
          <Text fw={400} size="md" truncate>Agent Workspace</Text>
        </Group>
        {props.onHide && (
          <Tooltip label="Hide sidebar">
            <ActionIcon variant="subtle" color="gray" onClick={props.onHide} aria-label="Hide sidebar" visibleFrom="sm">
              <IconLayoutSidebarLeftCollapse size={18} />
            </ActionIcon>
          </Tooltip>
        )}
      </Group>

      <Stack gap={2} px="sm" py={6} component="nav" aria-label="Main">
        <NavLink className={`${classes.item} ${classes.newChat}`} label="New chat" leftSection={<IconCirclePlusFilled size={20} />}
          active={props.newChatOpen} onClick={props.onNewChat} aria-current={props.newChatOpen ? "page" : undefined} />
        {props.catalog && (
          <NavLink className={classes.item} label="Tool catalog" leftSection={<IconPlugConnected size={18} />}
            active={props.catalog.open} onClick={props.catalog.onOpen} aria-current={props.catalog.open ? "page" : undefined} />
        )}
        <NavLink className={classes.item} label="Skills" leftSection={<IconSparkles size={18} />}
          active={props.skills.open} onClick={props.skills.onOpen} aria-current={props.skills.open ? "page" : undefined} />
      </Stack>

      {props.actionError && (
        <Alert color="red" variant="light" icon={<IconAlertCircle size={16} />} p="xs" mx="sm" mb={6} withCloseButton
          onClose={props.onDismissActionError} closeButtonLabel="Dismiss">
          <Text size="xs">{props.actionError}</Text>
        </Alert>
      )}
      <ScrollArea style={{ flex: 1 }} px="sm">
        <Stack gap="md" pt="sm" pb="sm">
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
            <Text size="sm" c="dimmed" px={4} className={classes.heading}>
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
      <Box className={classes.foot}>{props.foot}</Box>
    </Stack>
  );
}
