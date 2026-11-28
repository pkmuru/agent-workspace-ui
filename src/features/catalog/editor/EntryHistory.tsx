import { Alert, Badge, Box, Button, Group, Paper, SegmentedControl, Skeleton, Stack, Text, UnstyledButton } from "@mantine/core";
import { IconHistory, IconRestore } from "@tabler/icons-react";
import { Fragment, useMemo, useState } from "react";
import { WhoWhen } from "@/features/catalog/catalogUi";
import type { CatalogKind, CatalogRevision } from "@/features/catalog/spec/catalogSchema";
import { type DiffLine, diffLines, foldUnchanged, specText, summarize } from "@/features/catalog/spec/diff";
import { sameJson } from "@/features/catalog/spec/schemaProperties";
import { useRevisions } from "@/features/catalog/useCatalog";
import { CodePreview } from "@/ui/CodePreview";
import classes from "@/features/catalog/catalog.module.css";

function Line({ line }: { line: DiffLine }) {
  const sign = line.kind === "add" ? "+" : line.kind === "del" ? "−" : " ";
  return (
    <div className={classes.diffLine} data-kind={line.kind}>
      <span className={classes.diffNo}>{line.left ?? ""}</span>
      <span className={classes.diffNo}>{line.right ?? ""}</span>
      <span className={classes.diffSign} aria-hidden>{sign}</span>
      <span className={classes.diffText}>{line.text || " "}</span>
    </div>
  );
}

/** Line diff of two specs as JSON; unchanged stretches folded. */
export function DiffView({ before, after, beforeLabel, afterLabel }: { before: unknown; after: unknown; beforeLabel: string; afterLabel: string }) {
  const lines = useMemo(() => diffLines(specText(before), specText(after)), [before, after]);
  const blocks = useMemo(() => foldUnchanged(lines), [lines]);
  const [open, setOpen] = useState<ReadonlySet<number>>(new Set());
  const { added, removed } = summarize(lines);
  return (
    <Stack gap={6}>
      <Group gap="sm">
        <Text size="xs" c="dimmed"><span className={classes.legendDel}>−</span> {beforeLabel}</Text>
        <Text size="xs" c="dimmed"><span className={classes.legendAdd}>+</span> {afterLabel}</Text>
        <Text size="xs" c="dimmed">{added} added, {removed} removed</Text>
      </Group>
      <Paper withBorder radius="sm" className={classes.diff} role="table" aria-label={`Changes from ${beforeLabel} to ${afterLabel}`}>
        {blocks.map((block, i) => (
          <Fragment key={i}>
            {block.kind === "lines" || open.has(i)
              ? block.lines.map((line, j) => <Line key={j} line={line} />)
              : (
                <UnstyledButton className={classes.diffFold} onClick={() => setOpen((prev) => new Set(prev).add(i))}>
                  {block.count} unchanged {block.count === 1 ? "line" : "lines"}: show
                </UnstyledButton>
              )}
          </Fragment>
        ))}
      </Paper>
    </Stack>
  );
}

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
      <DiffView before={published} after={draft} beforeLabel="published" afterLabel={dirty ? "draft with unsaved edits" : "draft"} />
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
  const [view, setView] = useState<"diff" | "json">("diff");
  if (!name) return <Alert color="gray" variant="light">Not saved yet: revisions start with the first publish.</Alert>;
  if (revisions.isPending) return <Stack gap="xs">{[0, 1, 2].map((i) => <Skeleton key={i} h={44} />)}</Stack>;
  if (revisions.error) return <Alert color="red" variant="light" title="Couldn't load the history">{revisions.error.message}</Alert>;
  const items = revisions.data;
  if (items.length === 0) return <Alert color="gray" variant="light" icon={<IconHistory size={18} />}>No revisions yet: each publish adds one.</Alert>;
  const selected = items.find((r) => r.version === revision) ?? items[0];
  const live = published && items[0] && sameJson(items[0].spec, published) ? items[0].version : null;

  return (
    <Box className={classes.history}>
      <Stack gap={4} className={classes.historyList} role="listbox" aria-label="Revisions">
        {items.map((r) => (
          <UnstyledButton key={r.version} onClick={() => onSelect(r.version)} className={classes.revision} data-active={r.version === selected.version || undefined}
            role="option" aria-selected={r.version === selected.version}>
            <Group gap={6} justify="space-between" wrap="nowrap">
              <Text size="sm" fw={700}>Version {r.version}</Text>
              {r.version === live && <Badge size="xs" color="teal" variant="light">published</Badge>}
            </Group>
            <WhoWhen by={r.publishedBy} name={r.publishedByName} at={r.publishedAt} verb="published" />
          </UnstyledButton>
        ))}
      </Stack>
      <Stack gap="sm" style={{ minWidth: 0, flex: 1 }}>
        <Group justify="space-between">
          <SegmentedControl size="xs" value={view} onChange={(v) => setView(v as "diff" | "json")}
            data={[{ label: "Diff against the draft", value: "diff" }, { label: "JSON", value: "json" }]} />
          <Button size="xs" variant="light" leftSection={<IconRestore size={14} />} disabled={!canEdit} onClick={() => onRestore(selected)}>
            Restore into the draft
          </Button>
        </Group>
        {view === "json" ? <CodePreview text={specText(selected.spec)} maxLines={80} maxChars={30000} />
          : sameJson(selected.spec, draft) ? <Alert color="gray" variant="light">The draft is the same as version {selected.version}.</Alert>
          : <DiffView before={selected.spec} after={draft} beforeLabel={`version ${selected.version}`} afterLabel="draft" />}
      </Stack>
    </Box>
  );
}
