import { ActionIcon, Anchor, Group, Menu, NavLink, Stack, Text, Tooltip } from "@mantine/core";
import { IconChevronRight, IconDots, IconEdit, IconFolder, IconFolderOpen, IconMessagePlus, IconPlus, IconTrash } from "@tabler/icons-react";
import type { ReactNode } from "react";
import type { Project } from "@/features/projects/projectSchema";
import type { ProjectGroup } from "./sidebarGroups";
import classes from "./sidebar.module.css";

/** Chats shown under a project in the sidebar; the rest are on the project page. */
export const PROJECT_PREVIEW = 5;

export interface ProjectActions {
  newProject: () => void;
  openProject: (project: Project) => void;
  newChatIn: (project: Project) => void;
  renameProject: (project: Project) => void;
  deleteProject: (project: Project) => void;
}

interface ProjectSectionProps {
  groups: ProjectGroup[];
  loading: boolean;
  error?: string;
  onRetry: () => void;
  /** The project whose page is open, or that holds the open chat. */
  activeProjectId: string | null;
  /** The project page itself is open (not one of its chats). */
  projectPageOpen: boolean;
  expanded: ReadonlySet<string>;
  onToggle: (projectId: string, open?: boolean) => void;
  renderThread: (group: ProjectGroup, index: number) => ReactNode;
  actions: ProjectActions;
}

/** "Projects" in the sidebar: folders with their newest chats nested under them. */
export function ProjectSection({
  groups, loading, error, onRetry, activeProjectId, projectPageOpen, expanded, onToggle, renderThread, actions,
}: ProjectSectionProps) {
  return (
    <Stack gap={2}>
      <Group justify="space-between" px={4} wrap="nowrap">
        <Text size="sm" c="dimmed" className={classes.heading}>
          Projects
        </Text>
        <Tooltip label="New project">
          <ActionIcon size="sm" variant="subtle" color="gray" aria-label="New project" onClick={actions.newProject}>
            <IconPlus size={14} />
          </ActionIcon>
        </Tooltip>
      </Group>

      {error ? (
        <Text size="xs" c="dimmed" px={4}>
          Projects are unavailable.{" "}
          <Anchor component="button" size="xs" onClick={onRetry}>
            Retry
          </Anchor>
        </Text>
      ) : (
        !loading &&
        groups.length === 0 && (
          <Text size="xs" c="dimmed" px={4}>
            Group related chats. Create a project with +.
          </Text>
        )
      )}

      {groups.map((group) => {
        const { project, threads } = group;
        const open = expanded.has(project.id);
        const isActive = project.id === activeProjectId;
        return (
          <NavLink
            key={project.id}
            label={project.name}
            leftSection={open ? <IconFolderOpen size={18} /> : <IconFolder size={18} />}
            active={isActive && projectPageOpen}
            opened={open}
            // Opening a project shows its page and its chats; clicking the open page folds it.
            onChange={() => {}}
            onClick={() => {
              if (isActive && projectPageOpen) onToggle(project.id);
              else {
                actions.openProject(project);
                onToggle(project.id, true);
              }
            }}
            childrenOffset={0}
            // The right section holds the menu and our own chevron; don't rotate it as a whole.
            disableRightSectionRotation
            styles={{
              label: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
              children: { marginLeft: 20, paddingLeft: 6, borderLeft: "1px solid var(--mantine-color-default-border)" },
            }}
            rightSection={
              <Group gap={2} wrap="nowrap" onClick={(e) => e.stopPropagation()}>
                <Menu position="bottom-end" withinPortal>
                  <Menu.Target>
                    <ActionIcon size="sm" variant="subtle" color="gray" aria-label={`Actions for project ${project.name}`}>
                      <IconDots size={14} />
                    </ActionIcon>
                  </Menu.Target>
                  <Menu.Dropdown>
                    <Menu.Item leftSection={<IconMessagePlus size={14} />} onClick={() => actions.newChatIn(project)}>
                      New chat
                    </Menu.Item>
                    <Menu.Item leftSection={<IconEdit size={14} />} onClick={() => actions.renameProject(project)}>
                      Rename…
                    </Menu.Item>
                    <Menu.Divider />
                    <Menu.Item color="red" leftSection={<IconTrash size={14} />} onClick={() => actions.deleteProject(project)}>
                      Delete project…
                    </Menu.Item>
                  </Menu.Dropdown>
                </Menu>
                <ActionIcon size="sm" variant="subtle" color="gray" aria-label={open ? `Collapse ${project.name}` : `Expand ${project.name}`}
                  aria-expanded={open} onClick={() => onToggle(project.id)}>
                  <IconChevronRight size={14} style={{ transform: open ? "rotate(90deg)" : undefined, transition: "transform 150ms ease" }} />
                </ActionIcon>
              </Group>
            }
          >
            {/* Only an open project's chats are in the page (and in the tab order). */}
            {open && (
              <>
                {threads.length === 0 ? (
                  <Text size="xs" c="dimmed" px="sm" py={6}>
                    No chats yet
                  </Text>
                ) : (
                  threads.slice(0, PROJECT_PREVIEW).map((_, index) => renderThread(group, index))
                )}
                {threads.length > PROJECT_PREVIEW && (
                  <NavLink label={`See all (${threads.length})`} onClick={() => actions.openProject(project)}
                    styles={{ label: { fontSize: "var(--mantine-font-size-xs)", color: "var(--mantine-color-dimmed)" } }} />
                )}
              </>
            )}
          </NavLink>
        );
      })}
    </Stack>
  );
}
