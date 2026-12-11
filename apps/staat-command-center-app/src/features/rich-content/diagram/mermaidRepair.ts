/*
 * Mermaid's flowchart grammar is strict, and a model often writes what it rejects: a label
 * with brackets or quotes in it (`A[Start (init)]`), a node called `end`, an arrow typed
 * as "→", a comment after a statement, no first line. `repairFlowchart` rewrites those
 * the way mermaid wants them. It is tried only on source mermaid has already refused.
 *
 * A valid flowchart has one fault of mermaid's own: with labels drawn as SVG text (which
 * the PNG download needs) a ">" in a label is dropped, so "Score > 70" reads "Score 70".
 * `keepComparisons` writes it as mermaid's `#gt;`, and changes nothing else.
 */

const CLOSER: Record<string, string> = { "[": "]", "(": ")", "{": "}" };
/** The shapes written with a second pair inside the first: `[[x]]`, `[(x)]`, `[/x/]`, `([x])`, `((x))`, `{{x}}`. */
const INNER_PAIRS: Record<string, [string, string][]> = {
  "[": [["[", "]"], ["(", ")"], ["/", "/"], ["\\", "\\"], ["/", "\\"], ["\\", "/"]],
  "(": [["[", "]"], ["(", ")"]],
  "{": [["{", "}"]],
};
/** What cannot stand in a label without quotes, anywhere or at its start. */
const RISKY = /[()[\]{}|"]|^[/\\]/;
const ARROWS = /\s*[→⟶➜➔⇒]\s*/g;
/** Lines that are not nodes and edges: left as they are. */
const OTHER_LINE = /^(?:%%|classDef\b|class\s|style\s|linkStyle\b|click\s|direction\s|accTitle\b|accDescr\b|end\s*;?$)/;
const DIAGRAM =
  /^(?:flowchart|graph|sequenceDiagram|classDiagram|stateDiagram|erDiagram|gantt|pie|journey|mindmap|timeline|gitGraph|quadrantChart|xychart|sankey|block|packet|architecture|kanban|requirementDiagram|C4\w+|zenuml|radar|treemap)\b/;

/** A ">" that is not the end of a tag (`<br/>`), as the entity mermaid draws. */
function comparisons(text: string): string {
  // A markdown label ("`...`") is drawn by another path, which keeps the ">".
  if (/^\s*"?`/.test(text)) return text;
  return text.replace(/<\/?[a-zA-Z][^<>]*>|>/g, (found) => (found === ">" ? "#gt;" : found));
}

/**
 * A label as mermaid reads it. In a repair it is put in quotes when it holds what the
 * grammar would take for syntax, and a quote inside it becomes an apostrophe (mermaid
 * has no way to write one in SVG text).
 */
function labelOf(text: string, repair: boolean): string {
  const kept = comparisons(text);
  if (!repair) return kept;
  const label = kept.trim();
  if (label.length >= 2 && label.startsWith('"') && label.endsWith('"')) {
    const body = label.slice(1, -1);
    return body.includes('"') ? `"${body.replaceAll('"', "'")}"` : kept;
  }
  if (label === "" || label.startsWith("`") || !RISKY.test(label)) return kept;
  return `"${label.replaceAll('"', "'")}"`;
}

/** Where the bracket opened at `from` closes (brackets of its kind are counted, text in quotes is skipped), or -1. */
function closingAt(line: string, from: number): number {
  const open = line[from];
  const close = CLOSER[open];
  let depth = 0;
  for (let at = from; at < line.length; at++) {
    const char = line[at];
    if (char === '"') {
      const end = line.indexOf('"', at + 1);
      if (end < 0) return -1;
      at = end;
    } else if (char === open) depth++;
    else if (char === close && --depth === 0) return at;
  }
  return -1;
}

/** True when `open` and `close` pair up in the text: it is the inside of a shape, not prose with a bracket in it. */
function balanced(text: string, open: string, close: string): boolean {
  if (open === close) return !text.includes(open);
  let depth = 0;
  for (const char of text) {
    if (char === open) depth++;
    else if (char === close && --depth < 0) return false;
  }
  return depth === 0;
}

/** A node's shape (`[text]`, `([text])`, `{text}` ...) with its text quoted where needed. */
function repairShape(shape: string, repair: boolean): string {
  const quoted = (text: string) => labelOf(text, repair);
  const open = shape[0];
  const inner = shape.slice(1, -1);
  for (const [a, b] of INNER_PAIRS[open]) {
    const core = inner.slice(1, -1);
    if (inner.length > 2 && inner.startsWith(a) && inner.endsWith(b) && balanced(core, a, b)) {
      // "((x))" may hold a third pair: "(((x)))".
      const text = a === "(" && open === "(" && core.startsWith("(") && core.endsWith(")") ? `(${quoted(core.slice(1, -1))})` : quoted(core);
      return `${open}${a}${text}${b}${CLOSER[open]}`;
    }
  }
  return `${open}${quoted(inner)}${CLOSER[open]}`;
}

/** Text between the labels of a line: its arrows and ids. */
function repairPlain(text: string): string {
  return text
    .replace(ARROWS, " --> ")
    // "end" closes a subgraph, so it cannot name a node.
    .replace(/(?<![\w-])end(?![\w-])/g, "End");
}

/** A line of nodes and edges: its labels rewritten, and in a repair its arrows and ids too. */
function rewriteLine(line: string, repair: boolean): string {
  let rest = line;
  if (repair) {
    // A comment after a statement.
    rest = rest.replace(/\s%%(?!\{).*$/, "");
    // "A -- text (with brackets) --> B": the text of the edge in quotes.
    rest = rest.replace(
      /(?<![-=])(--|==)(?![-=>])\s+([^"|[\]>-][^"|>]*?[(){}[\]][^"|>]*?)\s+(-->|---|==>|===)/g,
      (_, from: string, text: string, to: string) => `${from} "${text}" ${to}`,
    );
  }
  let out = "";
  let plain = "";
  const flush = () => {
    out += repair ? repairPlain(plain) : plain;
    plain = "";
  };
  for (let at = 0; at < rest.length; at++) {
    const char = rest[at];
    if (char === '"') {
      const end = rest.indexOf('"', at + 1);
      const stop = end < 0 ? rest.length - 1 : end;
      flush();
      out += comparisons(rest.slice(at, stop + 1));
      at = stop;
    } else if (char in CLOSER && /[\p{L}\p{N}_]$/u.test(plain)) {
      // A bracket straight after an id opens that node's shape.
      const close = closingAt(rest, at);
      if (close < 0) {
        plain += char;
        continue;
      }
      flush();
      out += repairShape(rest.slice(at, close + 1), repair);
      at = close;
    } else if (char === "|") {
      const end = rest.indexOf("|", at + 1);
      if (end < 0) {
        plain += char;
        continue;
      }
      flush();
      out += `|${labelOf(rest.slice(at + 1, end), repair)}|`;
      at = end;
    } else plain += char;
  }
  flush();
  return out;
}

function rewrite(code: string, repair: boolean): string | null {
  const text = code.replace(/\r/g, "");
  const lines = text.split("\n");
  // Front matter is not ours to read.
  let start = 0;
  if (lines[0]?.trim() === "---") {
    const end = lines.indexOf("---", 1);
    start = end < 0 ? 0 : end + 1;
  }
  const first = lines.slice(start).findIndex((line) => line.trim() !== "" && !line.trim().startsWith("%%"));
  if (first < 0) return null;
  const head = lines[start + first].trim();
  const flowchart = /^(?:flowchart|graph)\b/.test(head);
  // No first line at all, but arrows: a flowchart without its "flowchart TD".
  const headless = repair && !DIAGRAM.test(head) && /-->|---|==>/.test(text);
  if (!flowchart && !headless) return null;

  let subgraphs = 0;
  const body = lines.map((line, at) => {
    const statement = line.trim();
    if (at < start || statement === "" || OTHER_LINE.test(statement) || (flowchart && at === start + first)) return line;
    const subgraph = /^subgraph\s+(.+)$/.exec(statement);
    if (!subgraph) return rewriteLine(line, repair);
    if (!repair) return line;
    const name = subgraph[1].trim();
    // "subgraph Data Layer (DB)": a title is given an id; "subgraph id[Title]" has one.
    if (/^[\w-]+\s*\[/.test(name)) return `subgraph ${rewriteLine(name, true)}`;
    return /^[\w-]+$/.test(name) || /^".*"$/.test(name) ? line : `subgraph sub${++subgraphs}["${name.replaceAll('"', "'")}"]`;
  });
  const rewritten = (headless ? ["flowchart TD", ...body] : body).join("\n");
  return rewritten === text ? null : rewritten;
}

/**
 * The source of a flowchart mermaid has refused, rewritten so that it accepts it, or null
 * when it is not a flowchart or there is nothing to rewrite.
 */
export function repairFlowchart(code: string): string | null {
  return rewrite(code, true);
}

/** The source of a valid flowchart with every ">" of its labels kept (see the top of this file), or null when it has none. */
export function keepComparisons(code: string): string | null {
  return rewrite(code, false);
}
