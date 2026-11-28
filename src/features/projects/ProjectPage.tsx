import { ActionIcon, Alert, Button, Group, Menu, Paper, ScrollArea, Stack, Text, ThemeIcon, Title } from "@mantine/core";
import { IconAlertCircle, IconDots, IconEdit, IconFolder, IconMessagePlus, IconTrash } from "@tabler/icons-react";
import { type ThreadRowContext, threadRow } from "@/features/threads/threadRow";
import type { ThreadSummary } from "@/features/threads/useThreads";
import type { Project } from "./projectSchema";

interface ProjectPageProps extends ThreadRowContext {
  project: Project;
  /** The project's chats the Agent Server returned, newest first. */
  threads: ThreadSummary[];
  onNewChat: () => void;
  onRename: () => void;
  onDelete: () => void;
}

/** A project: its name, its chats, and starting a new chat in it. */
export function ProjectPage({ project, threads, onNewChat, onRename, onDelete, ...rows }: ProjectPageProps) {
  return (
    <ScrollArea h="100%">
      <Stack gap="lg" maw={860} mx="auto" py="xl" px={{ base: "sm", sm: "lg" }}>
        <Group justify="space-between" wrap="nowrap" align="flex-start">
          <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
            <ThemeIcon variant="light" size={40} radius="sm">
              <IconFolder size={22} />
            </ThemeIcon>
            <Stack gap={0} style={{ minWidth: 0 }}>
              <Title order={2} style={{ overflowWrap: "anywhere" }}>
                {project.name}
              </Title>
              <Text size="sm" c="dimmed">
                {threads.length === 1 ? "1 chat" : `${threads.length} chats`}
              </Text>
            </Stack>
          </Group>
          <Group gap="xs" wrap="nowrap">
            <Button leftSection={<IconMessagePlus size={16} />} onClick={onNewChat}>
              New chat
            </Button>
            <Menu position="bottom-end">
              <Menu.Target>
                <ActionIcon variant="default" size="lg" aria-label="Project actions">
                  <IconDots size={16} />
                </ActionIcon>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Item leftSection={<IconEdit size={14} />} onClick={onRename}>
                  Rename…
                </Menu.Item>
                <Menu.Item color="red" leftSection={<IconTrash size={14} />} onClick={onDelete}>
                  Delete project…
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </Group>
        </Group>

        {threads.length === 0 ? (
          <Alert variant="light" color="gray" icon={<IconAlertCircle size={18} />}>
            No chats yet. Start one, or move a chat here from its ⋯ menu.
          </Alert>
        ) : (
          <Paper withBorder p={4}>
            <Stack gap={2}>{threads.map((thread) => threadRow(thread, rows))}</Stack>
          </Paper>
        )}
      </Stack>
    </ScrollArea>
  );
}
