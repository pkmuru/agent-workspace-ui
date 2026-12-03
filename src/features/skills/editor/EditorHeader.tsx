import { Badge, Box, Button, Group, Menu, Stack, Tabs, Text, Tooltip } from "@mantine/core";
import { IconArrowLeft, IconCopy, IconDeviceFloppy, IconDots, IconEyeOff, IconPencil, IconRocket, IconTrash } from "@tabler/icons-react";
import type { SkillEntry, SkillState } from "@/features/skills/skillSchema";
import type { SkillTab } from "@/features/skills/skillsRoute";
import { MOD_KEY, SKILL_STATE_HINTS } from "@/features/skills/skillsUi";
import { ReadOnlyNote } from "@/ui/entryUi";
import { StateBadge, WhoWhen } from "@/ui/entryUi";
import classes from "@/features/skills/skills.module.css";

/**
 * A skill page's header: back, name and state, who saved and published, the actions, and the tabs.
 * To read (any tab but the editor) the action is Edit, with Publish… and Save draft only when
 * there is something to publish or save; in the editor they are Done, Save draft and Publish….
 * Without edit rights there are no actions, only the reason.
 */
export function EditorHeader({
  entry, state, dirty, canEdit, readOnlyReason, tab, changes, revisionCount, saving,
  onBack, onTab, onEdit, onDone, onSave, onPublish, onDuplicate, onUnpublish, onDelete,
}: {
  entry: SkillEntry;
  /** The state shown: "changed" as soon as a published skill has unsaved edits. */
  state: SkillState;
  dirty: boolean;
  canEdit: boolean;
  readOnlyReason: string;
  tab: SkillTab;
  /** Lines added and removed against the published revision; null when not published. */
  changes: { added: number; removed: number } | null;
  revisionCount: number;
  saving: boolean;
  onBack: () => void;
  onTab: (tab: SkillTab) => void;
  /** Opens the editor. */
  onEdit: () => void;
  /** Leaves the editor for the Overview; unsaved edits are kept. */
  onDone: () => void;
  onSave: () => void;
  onPublish: () => void;
  onDuplicate: () => void;
  onUnpublish: () => void;
  onDelete: () => void;
}) {
  const editing = tab === "edit";
  /** Nothing to publish: the draft is what is published. */
  const published = !dirty && state === "published";
  const publishHint = dirty ? "Saves the draft first" : published ? "Already published as it is" : "New conversations get it";
  return (
    <Box className={classes.pageHeader} pb={0}>
      <Group justify="space-between" wrap="wrap" gap="sm" align="flex-start">
        <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }} align="flex-start">
          <Tooltip label="All skills">
            <Button variant="subtle" color="gray" size="compact-sm" px={4} onClick={onBack} aria-label="Back to all skills"><IconArrowLeft size={18} /></Button>
          </Tooltip>
          <Stack gap={2} style={{ minWidth: 0 }}>
            <Group gap="xs" wrap="nowrap">
              <Text fw={700} fz="lg" ff="monospace" style={{ overflowWrap: "anywhere" }}>{entry.name}</Text>
              <StateBadge state={state} hints={SKILL_STATE_HINTS} />
              {dirty && canEdit && (
                <Tooltip label={`Not saved. ${MOD_KEY}+S saves the draft.`}>
                  <Badge size="sm" color="yellow" variant="light" radius="sm">Unsaved changes</Badge>
                </Tooltip>
              )}
            </Group>
            <Group gap="sm">
              <WhoWhen by={entry.updatedBy} name={entry.updatedByName} at={entry.updatedAt} verb="Draft saved" />
              {entry.publishedAt && <WhoWhen by={entry.publishedBy} name={entry.publishedByName} at={entry.publishedAt} verb={`v${entry.publishedRevision ?? "?"} published`} />}
            </Group>
          </Stack>
        </Group>
        {canEdit && (
          <Group gap="xs" wrap="nowrap">
            {editing && <Button variant="subtle" color="gray" onClick={onDone}>Done</Button>}
            {(editing || dirty) && (
              <Tooltip label={`${MOD_KEY}+S`}>
                <Button variant="default" leftSection={<IconDeviceFloppy size={16} />} onClick={onSave} disabled={!dirty} loading={saving}>
                  Save draft
                </Button>
              </Tooltip>
            )}
            {(editing || !published) && (
              <Tooltip label={publishHint}>
                <Button variant={editing ? "filled" : "default"} leftSection={<IconRocket size={16} />} onClick={onPublish} disabled={published}>
                  Publish…
                </Button>
              </Tooltip>
            )}
            {!editing && <Button leftSection={<IconPencil size={16} />} onClick={onEdit}>Edit</Button>}
            <Menu position="bottom-end">
              <Menu.Target>
                <Button variant="default" px={8} aria-label="More actions"><IconDots size={16} /></Button>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Item leftSection={<IconCopy size={14} />} onClick={onDuplicate}>Duplicate…</Menu.Item>
                <Menu.Item leftSection={<IconEyeOff size={14} />} disabled={!entry.published} onClick={onUnpublish}>Unpublish…</Menu.Item>
                <Menu.Divider />
                <Menu.Item color="red" leftSection={<IconTrash size={14} />} onClick={onDelete}>Delete…</Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </Group>
        )}
      </Group>
      {!canEdit && <Box mt={6}><ReadOnlyNote reason={readOnlyReason} /></Box>}
      <Tabs value={tab} onChange={(value) => value && onTab(value as SkillTab)} mt={6}>
        <Tabs.List style={{ borderBottom: 0 }}>
          {editing ? <Tabs.Tab value="edit">Edit</Tabs.Tab> : <Tabs.Tab value="view">Overview</Tabs.Tab>}
          <Tabs.Tab value="changes" rightSection={changes && (changes.added || changes.removed) ? <Badge size="xs" variant="light" color="orange">+{changes.added} −{changes.removed}</Badge> : undefined}>
            Changes
          </Tabs.Tab>
          <Tabs.Tab value="history" rightSection={revisionCount ? <Badge size="xs" variant="light" color="gray">{revisionCount}</Badge> : undefined}>
            History
          </Tabs.Tab>
        </Tabs.List>
      </Tabs>
    </Box>
  );
}
