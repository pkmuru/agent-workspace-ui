/** Line diff (longest common subsequence). Texts are a few hundred lines, so O(n·m) is fine. */

/** One line of a diff. */
export interface DiffLine {
  kind: "same" | "add" | "del";
  text: string;
  /** 1-based line number on the left (old) and right (new) side. */
  left?: number;
  right?: number;
}

/** The lines of `after` against `before`: unchanged, added and removed. */
export function diffLines(before: string, after: string): DiffLine[] {
  const a = before.split("\n");
  const b = after.split("\n");
  const n = a.length;
  const m = b.length;
  // lcs[i][j]: length of the LCS of a[i..] and b[j..].
  const lcs = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  }
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) out.push({ kind: "same", text: a[i], left: ++i, right: ++j });
    // Removed lines before added ones, as diffs usually show them.
    else if (i < n && (j === m || lcs[i + 1][j] >= lcs[i][j + 1])) out.push({ kind: "del", text: a[i], left: ++i });
    else out.push({ kind: "add", text: b[j], right: ++j });
  }
  return out;
}

/** How many lines a diff adds and removes. */
export interface DiffSummary {
  added: number;
  removed: number;
}

/** Counts the added and removed lines. */
export function summarize(lines: DiffLine[]): DiffSummary {
  return { added: lines.filter((l) => l.kind === "add").length, removed: lines.filter((l) => l.kind === "del").length };
}

/** Runs of unchanged lines longer than 2·context are folded to the `context` lines around changes. */
export type DiffBlock = { kind: "lines"; lines: DiffLine[] } | { kind: "fold"; count: number; lines: DiffLine[] };

/** Splits a diff into changed stretches and folds of unchanged lines. */
export function foldUnchanged(lines: DiffLine[], context = 3): DiffBlock[] {
  const blocks: DiffBlock[] = [];
  let run: DiffLine[] = [];
  let changed: DiffLine[] = [];
  const flushRun = (atStart: boolean, atEnd: boolean) => {
    const head = atStart ? 0 : context;
    const tail = atEnd ? 0 : context;
    if (run.length > head + tail + 1) {
      if (head) changed.push(...run.slice(0, head));
      if (changed.length) blocks.push({ kind: "lines", lines: changed });
      blocks.push({ kind: "fold", count: run.length - head - tail, lines: run.slice(head, run.length - tail) });
      changed = tail ? run.slice(run.length - tail) : [];
    } else changed.push(...run);
    run = [];
  };
  let seenChange = false;
  for (const line of lines) {
    if (line.kind === "same") run.push(line);
    else {
      flushRun(!seenChange, false);
      seenChange = true;
      changed.push(line);
    }
  }
  flushRun(!seenChange, true);
  if (changed.length) blocks.push({ kind: "lines", lines: changed });
  return blocks;
}
