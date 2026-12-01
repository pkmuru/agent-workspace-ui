import { Group, Paper, Stack, Text, UnstyledButton } from "@mantine/core";
import { Fragment, useMemo, useState } from "react";
import { type DiffLine, diffLines, foldUnchanged, summarize } from "@/lib/diff";
import classes from "./DiffView.module.css";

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

/** Line diff of two texts; unchanged stretches folded. */
export function DiffView({ before, after, beforeLabel, afterLabel }: { before: string; after: string; beforeLabel: string; afterLabel: string }) {
  const lines = useMemo(() => diffLines(before, after), [before, after]);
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
