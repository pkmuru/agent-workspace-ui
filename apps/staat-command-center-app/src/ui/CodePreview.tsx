import { Box, Button, Code, ScrollArea, Text } from "@mantine/core";
import { useMemo, useState } from "react";

const wrap = { whiteSpace: "pre-wrap", wordBreak: "break-word" } as const;

function countLines(text: string): number {
  let lines = 1;
  for (let at = text.indexOf("\n"); at !== -1; at = text.indexOf("\n", at + 1)) lines++;
  return lines;
}

/** End of the first `maxLines` lines, capped at `maxChars`. */
function previewEnd(text: string, maxLines: number, maxChars: number): number {
  let at = -1;
  for (let line = 0; line < maxLines; line++) {
    at = text.indexOf("\n", at + 1);
    if (at === -1 || at >= maxChars) return Math.min(text.length, maxChars);
  }
  return Math.min(at, maxChars);
}

function size(text: string): string {
  const kb = text.length / 1024;
  const amount = kb < 1 ? `${text.length} characters` : kb < 1024 ? `${kb.toFixed(0)} KB` : `${(kb / 1024).toFixed(1)} MB`;
  return `${countLines(text).toLocaleString()} lines, ${amount}`;
}

/**
 * Long text (JSON, tool output) shown as its first lines, with "Show all". Tool
 * results can be megabytes; putting all of that in the page makes every layout slow.
 */
export function CodePreview({ text, maxLines = 12, maxChars = 1500, plain = false, mah }: {
  text: string;
  maxLines?: number;
  maxChars?: number;
  /** Plain monospace text instead of a code block (e.g. inside a table cell). */
  plain?: boolean;
  /** Scroll inside this height (the "Show all" button stays outside). */
  mah?: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const end = useMemo(() => previewEnd(text, maxLines, maxChars), [text, maxLines, maxChars]);
  const truncated = end < text.length;
  const shown = expanded || !truncated ? text : `${text.slice(0, end)}\n…`;
  const label = useMemo(() => (truncated ? size(text) : ""), [text, truncated]);
  const body = plain ? (
    <Text component="div" fz="xs" ff="monospace" style={wrap}>
      {shown}
    </Text>
  ) : (
    <Code block fz="xs" style={wrap}>
      {shown}
    </Code>
  );
  return (
    <Box>
      {mah ? <ScrollArea.Autosize mah={mah}>{body}</ScrollArea.Autosize> : body}
      {truncated && (
        <Button size="compact-xs" variant="subtle" mt={2} onClick={() => setExpanded((e) => !e)}>
          {expanded ? "Collapse" : `Show all (${label})`}
        </Button>
      )}
    </Box>
  );
}

/** Pretty JSON for a value, or the text as is. */
export function displayValue(value: unknown): string {
  if (typeof value === "string") return value;
  return JSON.stringify(value, null, 2) ?? String(value);
}
