import { ActionIcon, Group, Loader, Menu, NavLink, Text } from "@mantine/core";
import { IconCheck, IconDots, IconFolder, IconFolderMinus, IconFolderPlus, IconFolderShare, IconTrash } from "@tabler/icons-react";
import type { AgentInfo } from "@/features/agents/useAssistants";
import type { ThreadSummary } from "./useThreads";

/** The parts of a project a chat row needs. */
export type ProjectRef = { id: string; name: string };

export interface ThreadLinkProps {
  thread: ThreadSummary;
  agent?: AgentInfo;
  active: boolean;
  /** Its agent is answering right now (the chat may be in the background). */
  busy?: boolean;
  /** The project the chat is in, if any. */
  project?: ProjectRef;
  /** Every project, for "Move to project". */
  projects: readonly ProjectRef[];
  onOpen: () => void;
  onDelete: () => void;
  /** Move into a project, or out of its project with `null`. */
  onMove: (projectId: string | null) => void;
  /** Create a project and move the chat into it. */
  onNewProject: () => void;
}

/** One chat in the sidebar or on a project page, with its "⋯" menu. */
export function ThreadLink({ thread, agent, active, busy, project, projects, onOpen, onDelete, onMove, onNewProject }: ThreadLinkProps) {
  const waiting = !busy && thread.status === "interrupted";
  const title = thread.title || "Untitled conversation";
  return (
    <NavLink
      active={active}
      onClick={onOpen}
      disabled={!agent}
      label={title}
      description={
        <Group gap={4} wrap="nowrap" component="span">
          <Text span size="xs" c="dimmed" truncate>
            {agent?.name ?? thread.graphId ?? "Unknown agent"}
          </Text>
          {busy && (
            <Group gap={4} wrap="nowrap" component="span" style={{ flexShrink: 0 }}>
              <Text span size="xs" c="dimmed">
                · answering
              </Text>
              <Loader size={10} aria-hidden />
            </Group>
          )}
          {waiting && (
            <Text span size="xs" c="orange" style={{ flexShrink: 0 }}>
              · needs you
            </Text>
          )}
        </Group>
      }
      styles={{ label: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }}
      rightSection={
        <Menu position="bottom-end" withinPortal>
          <Menu.Target>
            <ActionIcon size="sm" variant="subtle" color="gray" aria-label={`Actions for ${title}`}
              onClick={(e) => e.stopPropagation()}>
              <IconDots size={14} />
            </ActionIcon>
          </Menu.Target>
          <Menu.Dropdown onClick={(e) => e.stopPropagation()}>
            <Menu.Sub>
              <Menu.Sub.Target>
                <Menu.Sub.Item leftSection={<IconFolderShare size={14} />}>Move to project</Menu.Sub.Item>
              </Menu.Sub.Target>
              <Menu.Sub.Dropdown>
                {projects.map((p) => (
                  <Menu.Item key={p.id} leftSection={p.id === project?.id ? <IconCheck size={14} /> : <IconFolder size={14} />}
                    disabled={p.id === project?.id} onClick={() => onMove(p.id)}>
                    {p.name}
                  </Menu.Item>
                ))}
                {projects.length > 0 && <Menu.Divider />}
                <Menu.Item leftSection={<IconFolderPlus size={14} />} onClick={onNewProject}>
                  New project…
                </Menu.Item>
              </Menu.Sub.Dropdown>
            </Menu.Sub>
            {project && (
              <Menu.Item leftSection={<IconFolderMinus size={14} />} onClick={() => onMove(null)}>
                Remove from project
              </Menu.Item>
            )}
            <Menu.Divider />
            <Menu.Item color="red" leftSection={<IconTrash size={14} />} onClick={onDelete}>
              Delete conversation
            </Menu.Item>
          </Menu.Dropdown>
        </Menu>
      }
    />
  );
}
