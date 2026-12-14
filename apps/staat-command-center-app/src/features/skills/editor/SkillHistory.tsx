import { Alert, Badge, Box, Button, Group, SegmentedControl, Skeleton, Splitter, Stack, Text, Tooltip, UnstyledButton } from "@mantine/core";
import { IconHistory, IconRestore } from "@tabler/icons-react";
import { useState } from "react";
import { sameBundle } from "@/features/skills/spec/skillDiff";
import type { SkillRevisionInfo, SkillSpec } from "@/features/skills/skillSchema";
import { useRevision, useRevisions } from "@/features/skills/useSkills";
import { fullTime, relativeTime } from "@/lib/format";
import { CodePreview } from "@/ui/CodePreview";
import { useWho, whoWhenDetail } from "@/ui/entryUi";
import { Markdown } from "@/ui/Markdown";
import { SplitColumns } from "@/ui/SplitColumns";
import { BundleDiff } from "./BundleDiff";
import classes from "@/features/skills/skills.module.css";

type View = "draft" | "previous" | "rendered";

function RevisionRow({ revision, active, live, onSelect }: { revision: SkillRevisionInfo; active: boolean; live: boolean; onSelect: (version: number) => void }) {
  const who = useWho();
  const person = who(revision.publishedBy, revision.publishedByName);
  return (
    <Tooltip label={whoWhenDetail(revision.publishedBy, revision.publishedByName, revision.publishedAt)} position="right" withArrow openDelay={400} multiline maw={320}>
      <UnstyledButton onClick={() => onSelect(revision.version)} className={classes.revision} data-active={active || undefined} role="option" aria-selected={active}>
        <Group gap="xs" justify="space-between" wrap="nowrap">
          <Text size="sm" fw={700}>v{revision.version}</Text>
          <Text size="xs" c="dimmed" style={{ whiteSpace: "nowrap" }}>{relativeTime(revision.publishedAt)}</Text>
        </Group>
        <Group gap="xs" justify="space-between" wrap="nowrap">
          <Text size="xs" c="dimmed" truncate="end" style={{ minWidth: 0 }}>{person || " "}</Text>
          {live && <Badge size="xs" color="teal" variant="light" style={{ flexShrink: 0 }}>Live</Badge>}
        </Group>
      </UnstyledButton>
    </Tooltip>
  );
}

/** A bundle as the agent reads it: the description, the instructions rendered, then each file. */
function RenderedBundle({ bundle }: { bundle: SkillSpec }) {
  return (
    <Stack gap="md">
      <Box>
        <Text size="xs" c="dimmed" fw={700} tt="uppercase">Description</Text>
        <Text size="sm">{bundle.description || "–"}</Text>
      </Box>
      <Box>
        <Text size="xs" c="dimmed" fw={700} tt="uppercase">Instructions</Text>
        <Markdown text={bundle.instructions} />
      </Box>
      {Object.keys(bundle.files).sort().map((path) => (
        <Box key={path}>
          <Text size="xs" ff="monospace" fw={700} mb={4}>{path}</Text>
          <CodePreview text={bundle.files[path]} maxLines={30} maxChars={20000} />
        </Box>
      ))}
    </Stack>
  );
}

/** The selected revision: a diff with the draft or the previous revision, or rendered. */
function RevisionDetail({ name, selected, previous, draft, live, canEdit, readOnlyReason, restoreLabel, onRestore }: {
  name: string;
  selected: SkillRevisionInfo;
  previous: SkillRevisionInfo | undefined;
  draft: SkillSpec | null;
  live: boolean;
  canEdit: boolean;
  readOnlyReason: string;
  restoreLabel: string;
  onRestore: (version: number) => void;
}) {
  const who = useWho();
  const [view, setView] = useState<View>(draft ? "draft" : "rendered");
  const revision = useRevision(name, selected.version);
  const before = useRevision(name, view === "previous" ? (previous?.version ?? null) : null);
  const person = who(selected.publishedBy, selected.publishedByName);
  const bundle = revision.data?.bundle;

  let body;
  if (revision.error) body = <Alert color="red" variant="light" title="Couldn't load this revision">{revision.error.message}</Alert>;
  else if (!bundle) body = <Stack gap="xs">{[0, 1, 2].map((i) => <Skeleton key={i} h={40} />)}</Stack>;
  else if (view === "rendered") body = <RenderedBundle bundle={bundle} />;
  else if (view === "draft") {
    body = !draft ? null : sameBundle(bundle, draft)
      ? <Alert color="gray" variant="light">The draft is the same as v{selected.version}.</Alert>
      : <BundleDiff before={bundle} after={draft} beforeLabel={`v${selected.version}`} afterLabel="draft" />;
  } else if (!previous) body = <Alert color="gray" variant="light">v{selected.version} is the first revision.</Alert>;
  else if (before.error) body = <Alert color="red" variant="light">{before.error.message}</Alert>;
  else if (!before.data) body = <Skeleton h={120} />;
  else body = <BundleDiff before={before.data.bundle} after={bundle} beforeLabel={`v${previous.version}`} afterLabel={`v${selected.version}`} />;

  return (
    <Stack gap="sm">
      <Group justify="space-between" align="flex-start" wrap="nowrap" gap="sm">
        <Box style={{ minWidth: 0 }}>
          <Group gap={6}>
            <Text fw={700}>Revision {selected.version}</Text>
            {live && <Badge size="xs" color="teal" variant="light">Live</Badge>}
          </Group>
          <Text size="xs" c="dimmed" style={{ overflowWrap: "anywhere" }}>Published {fullTime(selected.publishedAt)}{person ? ` by ${person}` : ""}</Text>
        </Box>
        <Tooltip label={canEdit ? "Its bundle becomes the draft. Publishing it is a separate step." : readOnlyReason} multiline maw={280}>
          <Button size="xs" variant="light" leftSection={<IconRestore size={14} />} disabled={!canEdit || !bundle} onClick={() => onRestore(selected.version)} style={{ flexShrink: 0 }}>
            {restoreLabel}
          </Button>
        </Tooltip>
      </Group>
      <SegmentedControl size="xs" value={view} onChange={(v) => setView(v as View)} style={{ alignSelf: "flex-start" }}
        data={[
          { label: "Diff with the draft", value: "draft", disabled: !draft },
          { label: "Diff with the previous revision", value: "previous" },
          { label: "Rendered", value: "rendered" },
        ]} />
      {body}
    </Stack>
  );
}

/**
 * The History tab: the revisions on the left (Live on the published one), the selected one on
 * the right. Also shown for a deleted skill (draft null), whose revisions outlive it.
 */
export function SkillHistory({ name, draft, publishedRevision, revision, onSelect, onRestore, canEdit, readOnlyReason }: {
  name: string;
  draft: SkillSpec | null;
  publishedRevision: number | null;
  revision: number | null;
  onSelect: (version: number) => void;
  onRestore: (version: number) => void;
  canEdit: boolean;
  readOnlyReason: string;
}) {
  const revisions = useRevisions(name);
  if (revisions.isPending) return <Stack gap="xs" p="lg">{[0, 1, 2].map((i) => <Skeleton key={i} h={44} />)}</Stack>;
  if (revisions.error) return <Box p="lg"><Alert color="red" variant="light" title="Couldn't load the history">{revisions.error.message}</Alert></Box>;
  const items = revisions.data;
  if (items.length === 0) return <Box p="lg"><Alert color="gray" variant="light" icon={<IconHistory size={18} />} maw={560}>No revisions yet: each publish adds one.</Alert></Box>;
  const index = Math.max(0, items.findIndex((r) => r.version === revision));
  const selected = items[index];

  return (
    <SplitColumns storageKey="skills.history" stackBelow="narrow">
      <Splitter.Pane defaultSize="260px" min="200px" max="480px" className={classes.historyList}>
        <Text size="xs" fw={700} c="dimmed" tt="uppercase" px={10} mb={6}>Revisions ({items.length})</Text>
        <Stack gap={2} role="listbox" aria-label="Revisions">
          {items.map((r) => <RevisionRow key={r.version} revision={r} active={r.version === selected.version} live={r.version === publishedRevision} onSelect={onSelect} />)}
        </Stack>
      </Splitter.Pane>
      <Splitter.Pane defaultSize={100} min={40} miw="40%" className={classes.historyDetail}>
        <RevisionDetail key={selected.version} name={name} selected={selected} previous={items[index + 1]} draft={draft}
          live={selected.version === publishedRevision} canEdit={canEdit} readOnlyReason={readOnlyReason}
          restoreLabel={draft ? "Restore into the draft" : "Restore"} onRestore={onRestore} />
      </Splitter.Pane>
    </SplitColumns>
  );
}
