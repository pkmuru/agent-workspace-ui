import type { Completion, CompletionContext, CompletionResult, CompletionSource } from "@codemirror/autocomplete";
import type { EditorView } from "@codemirror/view";
import { REFERENCE_KINDS, type ReferenceData, type ReferenceKind, type ReferenceRow, referenceRows } from "@/features/skills/spec/skillReferences";
import { MOD_KEY } from "@/features/skills/skillsUi";

/*
 * "/" in the skill editor: the References drawer's three lists at the cursor, for authors who know
 * the name. Built on basicSetup's autocompletion (CodeEditor registers the source); ↑ ↓ and Enter
 * choose, Esc closes and leaves the typed text.
 */

/** Rows shown per group; the drawer lists them all. */
const PER_GROUP = 8;

const SECTIONS: Record<ReferenceKind, { name: string; rank: number }> = {
  tools: { name: "Tools", rank: 0 },
  skills: { name: "Skills", rank: 1 },
  files: { name: "Files", rank: 2 },
};

/**
 * The "/" being typed: at the start of a line or after a space (so `references/a.md`, `https://…`
 * and `and/or` never open the list), and the text after it. `textBefore` is the line up to the
 * cursor; `offset` is where the "/" is in it. Null when there is none.
 */
export function slashAt(textBefore: string): { offset: number; query: string } | null {
  const match = /(^|\s)\/(\S*)$/.exec(textBefore);
  return match ? { offset: match.index + match[1].length, query: match[2] } : null;
}

/** The short text next to a name: its badge and the start of its description. */
function slashDetail(row: ReferenceRow): string {
  const description = row.description.length > 48 ? `${row.description.slice(0, 47)}…` : row.description;
  return [row.badge, description].filter(Boolean).join(" · ");
}

/** The groups the list shows for a query, in order, each cut to a few rows; empty groups left out. */
export function slashGroups(data: ReferenceData, query: string): { kind: ReferenceKind; rows: ReferenceRow[] }[] {
  return REFERENCE_KINDS
    .map((kind) => ({ kind, rows: referenceRows(kind, data, query).slice(0, PER_GROUP) }))
    .filter((group) => group.rows.length > 0);
}

/**
 * The completion source of the skill editor.
 * - `data`: the lists, read when "/" is typed;
 * - `choose`: what the drawer's Insert does (links a tool) and the text it inserts;
 * - `browse`: opens the drawer on a tab ("Browse all references…").
 */
export function referenceCompletions({ data, choose, browse }: {
  data: () => ReferenceData;
  choose: (kind: ReferenceKind, name: string) => string;
  browse: (kind: ReferenceKind) => void;
}): CompletionSource {
  return (context: CompletionContext): CompletionResult | null => {
    if (context.state.readOnly) return null;
    const line = context.state.doc.lineAt(context.pos);
    const slash = slashAt(line.text.slice(0, context.pos - line.from));
    if (!slash) return null;

    const replace = (view: EditorView, text: string, from: number, to: number) =>
      view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length }, userEvent: "input.complete" });
    const groups = slashGroups(data(), slash.query);
    const options: Completion[] = groups.flatMap(({ kind, rows }) => rows.map((row) => ({
      label: row.name,
      detail: slashDetail(row),
      section: SECTIONS[kind],
      apply: (view: EditorView, _completion: Completion, from: number, to: number) => replace(view, choose(kind, row.name), from, to),
    })));
    // Last, in the last group shown: the drawer on that group's tab, without the typed "/query".
    const best = groups[0]?.kind ?? "tools";
    options.push({
      label: "Browse all references…",
      detail: `${MOD_KEY}+K`,
      section: SECTIONS[groups.at(-1)?.kind ?? "tools"],
      apply: (view, _completion, from, to) => {
        replace(view, "", from, to);
        browse(best);
      },
    });
    return { from: line.from + slash.offset, options, filter: false };
  };
}
