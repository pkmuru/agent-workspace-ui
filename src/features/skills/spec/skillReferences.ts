import { LIMITS, toolNameProblem } from "@/features/skills/spec/skillChecks";
import type { CatalogTool, SkillSpec, SkillSummary } from "@/features/skills/skillSchema";

/*
 * What a skill can point at while it is written: tools, other skills and its own files. Shared by
 * the References drawer and the editor's "/" list, so both list and insert the same way. Pure.
 */

/** The drawer's tabs and the "/" list's groups. */
export type ReferenceKind = "tools" | "skills" | "files";

/** The order of the tabs and groups. */
export const REFERENCE_KINDS: ReferenceKind[] = ["tools", "skills", "files"];

/** One thing to insert: a tool, a skill or a file. */
export interface ReferenceRow {
  kind: ReferenceKind;
  name: string;
  description: string;
  /** A tool's "Not for", if it has one. */
  notFor?: string;
  /** "Draft", "Disabled" or "not in the tool catalog". */
  badge: string | null;
  /** A tool linked to this skill. */
  linked: boolean;
}

/** The lists a skill's references come from; the catalog and the skills may not have loaded yet. */
export interface ReferenceData {
  spec: SkillSpec;
  tools: CatalogTool[] | undefined;
  skills: SkillSummary[] | undefined;
}

/**
 * What choosing a reference does: the text to insert at the cursor, and the linked tools after it.
 * A tool is inserted as `name` and linked too (unless it is, or 20 are); a skill as "the `name`
 * skill" (a mention only); a file as a markdown link.
 */
export function referenceInsert(kind: ReferenceKind, name: string, linked: string[]): { text: string; tools: string[] } {
  if (kind === "skills") return { text: `the \`${name}\` skill`, tools: linked };
  if (kind === "files") return { text: `[${name}](${name})`, tools: linked };
  const link = !linked.includes(name) && linked.length < LIMITS.tools;
  return { text: `\`${name}\``, tools: link ? [...linked, name] : linked };
}

/** What is wrong with linking a tool by name, or null: the API's rules. */
export function linkProblem(name: string, linked: string[]): string | null {
  const problem = toolNameProblem(name);
  if (problem) return problem;
  if (linked.includes(name)) return `${name} is linked already.`;
  if (linked.length >= LIMITS.tools) return `At most ${LIMITS.tools} tools.`;
  return null;
}

/** Whether a row's name or description contains the search, ignoring case. */
export function matchesSearch(row: { name: string; description: string }, search: string): boolean {
  const q = search.trim().toLowerCase();
  return !q || row.name.toLowerCase().includes(q) || row.description.toLowerCase().includes(q);
}

/**
 * The rows of one kind that match the search.
 * - tools: the linked ones in the skill's order, then the rest of the catalog, published first;
 * - skills: published, then drafts, not counting this skill;
 * - files: this skill's supporting files, by path.
 */
export function referenceRows(kind: ReferenceKind, data: ReferenceData, search = ""): ReferenceRow[] {
  const { spec } = data;
  let rows: ReferenceRow[];
  if (kind === "tools") {
    const catalog = data.tools ?? [];
    const byName = new Map(catalog.map((t) => [t.name, t]));
    const toolBadge = (tool: CatalogTool | undefined) => (!tool ? "not in the tool catalog" : tool.state === "draft" ? "Draft" : !tool.enabled ? "Disabled" : null);
    const linked = spec.tools.map((name) => {
      const tool = byName.get(name);
      return { kind, name, description: tool?.description ?? "", notFor: tool?.not_for, badge: data.tools ? toolBadge(tool) : null, linked: true };
    });
    const rest = catalog
      .filter((t) => !spec.tools.includes(t.name))
      .sort((a, b) => Number(a.state === "draft") - Number(b.state === "draft") || a.name.localeCompare(b.name))
      .map((t) => ({ kind, name: t.name, description: t.description, notFor: t.not_for, badge: toolBadge(t), linked: false }));
    rows = [...linked, ...rest];
  } else if (kind === "skills") {
    rows = (data.skills ?? [])
      .filter((s) => s.name !== spec.name)
      .sort((a, b) => Number(a.state === "draft") - Number(b.state === "draft") || a.name.localeCompare(b.name))
      .map((s) => ({ kind, name: s.name, description: s.description, badge: s.state === "draft" ? "Draft" : null, linked: false }));
  } else {
    rows = Object.keys(spec.files).sort().map((path) => ({ kind, name: path, description: "", badge: null, linked: false }));
  }
  return rows.filter((row) => matchesSearch(row, search));
}
