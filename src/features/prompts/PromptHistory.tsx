import { Alert, Badge, Box, Button, Group, SegmentedControl, Skeleton, Splitter, Stack, Text, Tooltip, UnstyledButton } from "@mantine/core";
import { IconHistory, IconRestore } from "@tabler/icons-react";
import { useState } from "react";
import { fullTime, relativeTime } from "@/lib/format";
import { CodePreview } from "@/ui/CodePreview";
import { DiffView } from "@/ui/DiffView";
import { useWho, whoWhenDetail } from "@/ui/entryUi";
import { SplitColumns } from "@/ui/SplitColumns";
import type { PromptRevision } from "./promptSchema";
import { usePromptRevisions } from "./usePrompts";
import classes from "./prompts.module.css";

/** The Changes tab: what publishing the draft would change in the template. */
export function PromptChanges({ draft, published, dirty }: { draft: string; published: string | null; dirty: boolean }) {
  if (published === null) {
    return (
      <Stack gap="sm">
        <Alert color="gray" variant="light">This template is not published, so publishing adds all of it.</Alert>
        <CodePreview text={draft} maxLines={80} maxChars={30000} />
      </Stack>
    );
  }
  if (draft === published) return <Alert color="teal" variant="light">The draft is what is published: publishing would change nothing.</Alert>;
  return (
    <Stack gap="sm">
      <Text size="sm">What publishing changes in the template{dirty ? " (unsaved edits included; publishing saves them first)" : ""}:</Text>
      <DiffView before={published} after={draft} beforeLabel="published" afterLabel={dirty ? "draft with unsaved edits" : "draft"} />
    </Stack>
  );
}

/** The History tab: every published version, the chosen one against the draft, and Restore. */
export function PromptHistory({ name, draft, published, revision, canEdit, onSelect, onRestore }: {
  name: string;
  /** The draft's template, with the edits not saved yet. */
  draft: string;
  /** The published template; null while not published. */
  published: string | null;
  /** The selected version (from the URL); null for the newest. */
  revision: number | null;
  canEdit: boolean;
  onSelect: (version: number) => void;
  onRestore: (version: number) => void;
}) {
  const revisions = usePromptRevisions(name);
  const who = useWho();
  const [view, setView] = useState<"diff" | "text">("diff");
  if (revisions.isPending) return <Stack gap="xs" p="lg" aria-busy="true" aria-label="Loading the history">{[0, 1, 2].map((i) => <Skeleton key={i} h={44} />)}</Stack>;
  if (revisions.error) return <Box p="lg"><Alert color="red" variant="light" title="Couldn't load the history">{revisions.error.message}</Alert></Box>;
  const items = revisions.data;
  if (items.length === 0) return <Box p="lg"><Alert color="gray" variant="light" icon={<IconHistory size={18} />}>No revisions yet: each publish adds one.</Alert></Box>;
  const selected = items.find((r) => r.version === revision) ?? items[0];
  const live = published !== null && items[0].spec.template === published ? items[0].version : null;
  const person = who(selected.publishedBy, selected.publishedByName);

  return (
    <SplitColumns storageKey="prompts.history" stackBelow="narrow">
      <Splitter.Pane defaultSize="280px" min="200px" max="480px" className={classes.historyList}>
        <Text size="xs" fw={700} c="dimmed" tt="uppercase" px={10} mb={6}>Revisions ({items.length})</Text>
        <Stack gap={2} role="listbox" aria-label="Revisions">
          {items.map((r) => <RevisionRow key={r.version} revision={r} active={r.version === selected.version} live={r.version === live} onSelect={onSelect} />)}
        </Stack>
      </Splitter.Pane>
      <Splitter.Pane defaultSize={100} min={40} miw="40%" className={classes.historyDetail}>
        <Stack gap="sm">
          <Group justify="space-between" align="flex-start" wrap="nowrap" gap="sm">
            <Box style={{ minWidth: 0 }}>
              <Group gap={6}>
                <Text fw={700}>Version {selected.version}</Text>
                {selected.version === live && <Badge size="xs" color="teal" variant="light">published</Badge>}
              </Group>
              <Text size="xs" c="dimmed" style={{ overflowWrap: "anywhere" }}>
                Published {fullTime(selected.publishedAt)}{person ? ` by ${person}` : ""}
              </Text>
            </Box>
            <Button size="xs" variant="light" leftSection={<IconRestore size={14} />} disabled={!canEdit} onClick={() => onRestore(selected.version)} style={{ flexShrink: 0 }}>
              Restore into the draft
            </Button>
          </Group>
          <SegmentedControl size="xs" value={view} onChange={(v) => setView(v as "diff" | "text")} style={{ alignSelf: "flex-start" }}
            data={[{ label: "Diff against the draft", value: "diff" }, { label: "Template", value: "text" }]} />
          {view === "text" ? <CodePreview text={selected.spec.template} maxLines={80} maxChars={30000} />
            : selected.spec.template === draft ? <Alert color="gray" variant="light">The draft is the same as version {selected.version}.</Alert>
            : <DiffView before={selected.spec.template} after={draft} beforeLabel={`version ${selected.version}`} afterLabel="draft" />}
        </Stack>
      </Splitter.Pane>
    </SplitColumns>
  );
}

/** One revision in the list: the version and when, then who, cut to the column's width. */
function RevisionRow({ revision, active, live, onSelect }: { revision: PromptRevision; active: boolean; live: boolean; onSelect: (version: number) => void }) {
  const who = useWho();
  const person = who(revision.publishedBy, revision.publishedByName);
  return (
    <Tooltip label={whoWhenDetail(revision.publishedBy, revision.publishedByName, revision.publishedAt)} position="right" withArrow openDelay={400} multiline maw={320}>
      <UnstyledButton onClick={() => onSelect(revision.version)} className={classes.revision} data-active={active || undefined} role="option" aria-selected={active}>
        <Group gap="xs" justify="space-between" wrap="nowrap">
          <Text size="sm" fw={700}>Version {revision.version}</Text>
          <Text size="xs" c="dimmed" style={{ whiteSpace: "nowrap" }}>{relativeTime(revision.publishedAt)}</Text>
        </Group>
        <Group gap="xs" justify="space-between" wrap="nowrap">
          <Text size="xs" c="dimmed" truncate="end" style={{ minWidth: 0 }}>{person || " "}</Text>
          {live && <Badge size="xs" color="teal" variant="light" style={{ flexShrink: 0 }}>published</Badge>}
        </Group>
      </UnstyledButton>
    </Tooltip>
  );
}
