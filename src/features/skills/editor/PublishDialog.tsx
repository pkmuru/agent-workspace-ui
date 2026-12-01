import { Button, Group, Modal, Stack, Text } from "@mantine/core";
import { bundleSummary } from "@/features/skills/spec/skillDiff";
import type { SkillSpec } from "@/features/skills/skillSchema";

/** Confirms a publish: what changes, which agents have the skill by default, and who gets it when. */
export function PublishDialog({ opened, name, draft, published, agentIds, nextRevision, busy, onClose, onConfirm }: {
  opened: boolean;
  name: string;
  draft: SkillSpec;
  published: SkillSpec | null;
  /** Agents that list this skill by default. */
  agentIds: string[];
  nextRevision: number;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const summary = published ? bundleSummary(published, draft) : null;
  const files = Object.keys(draft.files).length;
  return (
    <Modal opened={opened} onClose={onClose} title={`Publish ${name}?`}>
      <Stack gap="sm">
        {summary ? (
          <Stack gap={2}>
            <Text size="sm"><b>+{summary.added} −{summary.removed}</b> lines against the published revision.</Text>
            {summary.filesAdded.length > 0 && <Text size="sm">Files added: <Text span ff="monospace" size="sm">{summary.filesAdded.join(", ")}</Text></Text>}
            {summary.filesRemoved.length > 0 && <Text size="sm">Files removed: <Text span ff="monospace" size="sm">{summary.filesRemoved.join(", ")}</Text></Text>}
          </Stack>
        ) : (
          <Text size="sm">First publish: SKILL.md{files ? ` and ${files === 1 ? "1 file" : `${files} files`}` : ""}.</Text>
        )}
        <Text size="sm">
          {agentIds.length > 0
            ? <>Default for: <Text span ff="monospace" size="sm">{agentIds.join(", ")}</Text>.</>
            : "No agent has it as a default: conversations get it only when someone chooses it."}
        </Text>
        <Text size="sm">New conversations get revision {nextRevision}. Conversations already running keep the revision they started with.</Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose} data-autofocus>Cancel</Button>
          <Button onClick={onConfirm} loading={busy}>Publish revision {nextRevision}</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
