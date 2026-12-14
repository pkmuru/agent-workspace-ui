import { Alert, Badge, Box, Button, Group, SegmentedControl, Skeleton, Splitter, Stack, Text, Tooltip, UnstyledButton } from "@mantine/core";
import { IconHistory, IconRestore } from "@tabler/icons-react";
import { useState } from "react";
import { fullTime, relativeTime } from "@/lib/format";
import type { CatalogKind, CatalogRevision } from "@/features/catalog/spec/catalogSchema";
import { specText } from "@/features/catalog/spec/diff";
import { sameJson } from "@/features/catalog/spec/schemaProperties";
import { useRevisions } from "@/features/catalog/useCatalog";
import { CodePreview } from "@/ui/CodePreview";
import { DiffView } from "@/ui/DiffView";
import { useWho, whoWhenDetail } from "@/ui/entryUi";
import { SplitColumns } from "@/ui/SplitColumns";
import classes from "@/features/catalog/catalog.module.css";

export function ChangesView({ draft, published, dirty, kindLabel }: { draft: Record<string, unknown>; published: Record<string, unknown> | null; dirty: boolean; kindLabel: string }) {
  if (!published) {
    return (
      <Stack gap="sm">
        <Alert color="gray" variant="light">
          This {kindLabel} has never been published, so publishing adds all of it. The MCP server serves it a few seconds after you publish.
        </Alert>
        <CodePreview text={specText(draft)} maxLines={60} maxChars={20000} />
      </Stack>
    );
  }
  if (sameJson(draft, published)) {
    return <Alert color="teal" variant="light">The draft is what is published: publishing would change nothing.</Alert>;
  }
  return (
    <Stack gap="sm">
      <Text size="sm">What publishing changes for the agents{dirty ? " (unsaved edits included; publishing saves them first)" : ""}:</Text>
      <DiffView before={specText(published)} after={specText(draft)} beforeLabel="published" afterLabel={dirty ? "draft with unsaved edits" : "draft"} />
    </Stack>
  );
}

export function HistoryView({ kind, name, draft, published, revision, onSelect, onRestore, canEdit }: {
  kind: CatalogKind;
  name: string | null;
  draft: Record<string, unknown>;
  published: Record<string, unknown> | null;
  revision: number | null;
  onSelect: (version: number) => void;
  onRestore: (revision: CatalogRevision) => void;
  canEdit: boolean;
}) {
  const revisions = useRevisions(kind, name);
  const who = useWho();
  const [view, setView] = useState<"diff" | "json">("diff");
  if (!name) return <Box p="lg"><Alert color="gray" variant="light">Not saved yet: revisions start with the first publish.</Alert></Box>;
  if (revisions.isPending) return <Stack gap="xs" p="lg">{[0, 1, 2].map((i) => <Skeleton key={i} h={44} />)}</Stack>;
  if (revisions.error) return <Box p="lg"><Alert color="red" variant="light" title="Couldn't load the history">{revisions.error.message}</Alert></Box>;
  const items = revisions.data;
  if (items.length === 0) return <Box p="lg"><Alert color="gray" variant="light" icon={<IconHistory size={18} />}>No revisions yet: each publish adds one.</Alert></Box>;
  const selected = items.find((r) => r.version === revision) ?? items[0];
  const live = published && items[0] && sameJson(items[0].spec, published) ? items[0].version : null;
  const person = who(selected.publishedBy, selected.publishedByName);

  // Split panel: the revisions on the left, the chosen one on the right; each scrolls on its own.
  return (
    <SplitColumns storageKey="catalog.history" stackBelow="narrow">
      <Splitter.Pane defaultSize="280px" min="200px" max="480px" className={classes.historyList}>
        <Text size="xs" fw={700} c="dimmed" tt="uppercase" px={10} mb={6}>Revisions ({items.length})</Text>
        <Stack gap={2} role="listbox" aria-label="Revisions">
          {items.map((r) => (
            <RevisionRow key={r.version} revision={r} active={r.version === selected.version} live={r.version === live} onSelect={onSelect} />
          ))}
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
              {/* A long display name wraps here, where there is room for all of it. */}
              <Text size="xs" c="dimmed" style={{ overflowWrap: "anywhere" }}>
                Published {fullTime(selected.publishedAt)}{person ? ` by ${person}` : ""}
              </Text>
            </Box>
            <Button size="xs" variant="light" leftSection={<IconRestore size={14} />} disabled={!canEdit} onClick={() => onRestore(selected)} style={{ flexShrink: 0 }}>
              Restore into the draft
            </Button>
          </Group>
          <SegmentedControl size="xs" value={view} onChange={(v) => setView(v as "diff" | "json")} style={{ alignSelf: "flex-start" }}
            data={[{ label: "Diff against the draft", value: "diff" }, { label: "JSON", value: "json" }]} />
          {view === "json" ? <CodePreview text={specText(selected.spec)} maxLines={80} maxChars={30000} />
            : sameJson(selected.spec, draft) ? <Alert color="gray" variant="light">The draft is the same as version {selected.version}.</Alert>
            : <DiffView before={specText(selected.spec)} after={specText(draft)} beforeLabel={`version ${selected.version}`} afterLabel="draft" />}
        </Stack>
      </Splitter.Pane>
    </SplitColumns>
  );
}

/**
 * One revision in the list: the version and when on the first line, who on the second, cut to the
 * column's width. The tooltip and the detail pane show the whole name.
 */
function RevisionRow({ revision, active, live, onSelect }: {
  revision: CatalogRevision;
  active: boolean;
  live: boolean;
  onSelect: (version: number) => void;
}) {
  const who = useWho();
  const person = who(revision.publishedBy, revision.publishedByName);
  return (
    <Tooltip label={whoWhenDetail(revision.publishedBy, revision.publishedByName, revision.publishedAt)}
      position="right" withArrow openDelay={400} multiline maw={320}>
      <UnstyledButton onClick={() => onSelect(revision.version)} className={classes.revision} data-active={active || undefined}
        role="option" aria-selected={active}>
        <Group gap="xs" justify="space-between" wrap="nowrap">
          <Text size="sm" fw={700}>Version {revision.version}</Text>
          <Text size="xs" c="dimmed" style={{ whiteSpace: "nowrap" }}>{relativeTime(revision.publishedAt)}</Text>
        </Group>
        <Group gap="xs" justify="space-between" wrap="nowrap">
          <Text size="xs" c="dimmed" truncate="end" style={{ minWidth: 0 }}>{person || " "}</Text>
          {live && <Badge size="xs" color="teal" variant="light" style={{ flexShrink: 0 }}>published</Badge>}
        </Group>
      </UnstyledButton>
    </Tooltip>
  );
}
