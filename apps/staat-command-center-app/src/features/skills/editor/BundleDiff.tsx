import { Alert, Badge, Group, Stack, Text } from "@mantine/core";
import { changedParts, sameBundle } from "@/features/skills/spec/skillDiff";
import type { SkillSpec } from "@/features/skills/skillSchema";
import { DiffView } from "@/ui/DiffView";

const CHANGE_COLOR = { changed: "orange", added: "teal", removed: "red" } as const;

/** One diff per changed part of two bundles: description, instructions, then each file. */
export function BundleDiff({ before, after, beforeLabel, afterLabel }: { before: SkillSpec; after: SkillSpec; beforeLabel: string; afterLabel: string }) {
  const parts = changedParts(before, after);
  return (
    <Stack gap="lg">
      {parts.map((part) => (
        <Stack key={part.field} gap={6}>
          <Group gap="xs">
            <Text fw={700} size="sm" ff={part.field.startsWith("files.") ? "monospace" : undefined}>{part.label}</Text>
            <Badge size="xs" variant="light" color={CHANGE_COLOR[part.change]}>{part.change}</Badge>
          </Group>
          <DiffView before={part.before} after={part.after} beforeLabel={beforeLabel} afterLabel={afterLabel} />
        </Stack>
      ))}
    </Stack>
  );
}

/** The Changes tab: the draft against what is published. */
export function SkillChanges({ draft, published, dirty }: { draft: SkillSpec; published: SkillSpec | null; dirty: boolean }) {
  if (!published) return <Alert color="gray" variant="light" maw={560}>Nothing to compare: this skill is not published.</Alert>;
  if (sameBundle(draft, published)) return <Alert color="teal" variant="light" maw={560}>No changes: the draft is what is published.</Alert>;
  return (
    <Stack gap="sm">
      <Text size="sm">What publishing changes{dirty ? " (unsaved edits included; publishing saves them first)" : ""}:</Text>
      <BundleDiff before={published} after={draft} beforeLabel="published" afterLabel={dirty ? "draft with unsaved edits" : "draft"} />
    </Stack>
  );
}
