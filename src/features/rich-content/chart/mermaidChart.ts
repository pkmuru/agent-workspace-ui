import type { ChartBlock, Row } from "@/features/rich-content/blockSchema";

/*
 * Agents sometimes write a chart as mermaid (`pie`, `xychart-beta`) and not as a ```chart
 * fence. Mermaid draws those as a still picture; read here, the same source becomes a
 * chart block, drawn like every other chart (hover, legend, "Show data").
 */

/** A title as mermaid writes it: in quotes, or bare words. */
function unquote(text: string): string {
  const trimmed = text.trim();
  const quoted = /^"((?:[^"\\]|\\.)*)"$/.exec(trimmed);
  return quoted ? quoted[1] : trimmed;
}

/** The items of `[a, "b, c", 3]`, without the brackets. */
function listItems(list: string): string[] {
  return [...list.matchAll(/\s*(?:"((?:[^"\\]|\\.)*)"|([^,]*?))\s*(?:,|$)/g)].map((item) => (item[1] ?? item[2]).trim()).filter((item) => item !== "");
}

/**
 * The lines that say something: no front matter, directives or comments. The title of
 * the front matter (`title: ...`) is given back too.
 */
function sourceLines(code: string): { lines: string[]; title?: string } {
  let body = code.replace(/\r/g, "");
  let title: string | undefined;
  const front = /^\s*---\n([\s\S]*?)\n---\n/.exec(body);
  if (front) {
    title = /^title:\s*(.+)$/m.exec(front[1])?.[1];
    body = body.slice(front[0].length);
  }
  const lines = body
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("%%") && !/^acc(?:Title|Descr)\b/.test(line));
  return { lines, title: title === undefined ? undefined : unquote(title) };
}

function pieChart(lines: string[], frontTitle: string | undefined): ChartBlock | null {
  let title = frontTitle;
  // "pie", "pie showData", "pie title Shares": the first line may carry the title.
  const head = /^pie\b\s*(?:showData\b)?\s*(?:title\s+(.+))?$/.exec(lines[0]);
  if (!head) return null;
  if (head[1]) title = unquote(head[1]);
  const data: Row[] = [];
  for (const line of lines.slice(1)) {
    const named = /^title\s+(.+)$/.exec(line);
    if (named) {
      title = unquote(named[1]);
      continue;
    }
    if (/^showData$/.test(line)) continue;
    const slice = /^"((?:[^"\\]|\\.)*)"\s*:\s*(-?\d+(?:\.\d+)?)$/.exec(line);
    // A line this does not know: mermaid draws the diagram, as before.
    if (!slice) return null;
    data.push({ name: slice[1], value: Number(slice[2]) });
  }
  if (data.length === 0) return null;
  return { type: "chart", kind: "pie", title, data, x: "name", series: [{ key: "value", label: "Value" }] };
}

function xyChart(lines: string[], frontTitle: string | undefined): ChartBlock | null {
  if (!/^xychart(?:-beta)?(?:\s+(?:horizontal|vertical))?$/.test(lines[0])) return null;
  let title = frontTitle;
  let categories: string[] | undefined;
  let measure: string | undefined;
  const drawn: { kind: "bar" | "line"; name?: string; values: (number | null)[] }[] = [];
  for (const line of lines.slice(1)) {
    const named = /^title\s+(.+)$/.exec(line);
    if (named) {
      title = unquote(named[1]);
      continue;
    }
    const xAxis = /^x-axis\s+(.*)$/.exec(line);
    if (xAxis) {
      const list = /\[(.*)\]\s*$/.exec(xAxis[1]);
      // An axis given as a range of numbers ("1 --> 12") names no categories: they are counted below.
      if (list) categories = listItems(list[1]);
      continue;
    }
    const yAxis = /^y-axis\s+(.*)$/.exec(line);
    if (yAxis) {
      // "y-axis "Revenue" 0 --> 100": the name of what is measured, without the range.
      const name = yAxis[1].replace(/-?\d+(?:\.\d+)?\s*-->\s*-?\d+(?:\.\d+)?\s*$/, "").trim();
      if (name) measure = unquote(name);
      continue;
    }
    const plot = /^(bar|line)\s+(?:("(?:[^"\\]|\\.)*"|[^\s[]+)\s+)?\[(.*)\]$/.exec(line);
    if (!plot) return null;
    const values = listItems(plot[3]).map((item) => (Number.isFinite(Number(item)) ? Number(item) : null));
    drawn.push({ kind: plot[1] as "bar" | "line", name: plot[2] === undefined ? undefined : unquote(plot[2]), values });
  }
  if (drawn.length === 0) return null;
  // Bars with a line over them are two kinds of mark in one chart, which a chart block cannot say.
  if (drawn.some((plot) => plot.kind !== drawn[0].kind)) return null;
  const points = Math.max(...drawn.map((plot) => plot.values.length));
  if (points === 0) return null;
  const series = drawn.map((plot, at) => ({
    key: `s${at + 1}`,
    label: plot.name ?? (drawn.length === 1 ? (measure ?? title ?? "Value") : `Series ${at + 1}`),
  }));
  const data: Row[] = Array.from({ length: points }, (_, at) => {
    const row: Row = { category: categories?.[at] ?? String(at + 1) };
    drawn.forEach((plot, which) => {
      row[series[which].key] = plot.values[at] ?? null;
    });
    return row;
  });
  return { type: "chart", kind: drawn[0].kind, title, data, x: "category", series };
}

/** The chart that mermaid source describes (a pie, or the bars or lines of an xychart), or null for every other diagram. */
export function chartOfMermaid(code: string): ChartBlock | null {
  const { lines, title } = sourceLines(code);
  if (lines.length === 0) return null;
  if (/^pie\b/.test(lines[0])) return pieChart(lines, title);
  if (/^xychart\b/.test(lines[0])) return xyChart(lines, title);
  return null;
}
