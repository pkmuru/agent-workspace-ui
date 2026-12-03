import { DEFAULT_PROMPT, type PromptEntry, type PromptList, TEMPLATE_MAX } from "./promptSchema";

/*
 * Which template writes whose prompt. The API's order (GET /api/prompts/published): the agent's
 * own template when it is published, else "default" when that is published, else the built-in
 * one. Pure, so it is unit-tested.
 */

/** An agent as these pages need it. `id` is what the agent sends as agentId. */
export interface PromptAgent {
  id: string;
  name: string;
}

/** Whose template writes a prompt: the agent's own, "default", or the API's built-in one. */
export type PromptSource = "own" | "default" | "builtin";

/** One line of the list: "default" or an agent. */
export interface PromptRow {
  /** The template's name: "default" or the agent's id. */
  name: string;
  /** The agent's display name; empty for "default" and for a template whose agent is not deployed here. */
  agentName: string;
  /** The stored template of that name, if there is one. */
  entry: PromptEntry | null;
  /** What writes this agent's prompt now. For "default": "default" when published, else "builtin". */
  source: PromptSource;
}

const isPublished = (entry: PromptEntry | null | undefined) => !!entry?.published;

/** Whose template writes the prompt of the agent (or of "default") named `name`. */
export function sourceOf(name: string, items: PromptEntry[]): PromptSource {
  const find = (wanted: string) => items.find((item) => item.name === wanted);
  if (name !== DEFAULT_PROMPT && isPublished(find(name))) return "own";
  return isPublished(find(DEFAULT_PROMPT)) ? "default" : "builtin";
}

/**
 * The rows to show: "default" first, then the deployed agents by name, then stored templates
 * whose agent is not among them (another deployment's, or an agent that was removed).
 */
export function promptRows(items: PromptEntry[], agents: PromptAgent[]): PromptRow[] {
  const byName = new Map(items.map((item) => [item.name, item]));
  const row = (name: string, agentName: string): PromptRow => ({ name, agentName, entry: byName.get(name) ?? null, source: sourceOf(name, items) });
  const seen = new Set([DEFAULT_PROMPT]);
  const rows = [row(DEFAULT_PROMPT, "")];
  for (const agent of [...agents].sort((a, b) => a.name.localeCompare(b.name))) {
    if (seen.has(agent.id)) continue; // two assistants of one graph send the same id
    seen.add(agent.id);
    rows.push(row(agent.id, agent.name));
  }
  for (const item of items) if (!seen.has(item.name)) rows.push(row(item.name, ""));
  return rows;
}

/**
 * The text a template that is not stored yet starts with: what writes that agent's prompt now,
 * so saving it unchanged changes nothing for the agent.
 */
export function startingTemplate(name: string, list: Pick<PromptList, "items" | "builtinTemplate">): string {
  const fallback = list.items.find((item) => item.name === DEFAULT_PROMPT)?.published;
  return name !== DEFAULT_PROMPT && fallback ? fallback.template : list.builtinTemplate;
}

const NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/;
const NAME_MAX = 128;
/** Paths of the API under /api/prompts: no template may have these names. */
const RESERVED_NAMES = ["published", "preview"];

/** What is wrong with a template's name (an agent's id, or "default"), or null: the API's rule. */
export function promptNameProblem(name: string): string | null {
  if (!name) return "Enter an agent ID.";
  if (name.length > NAME_MAX) return `At most ${NAME_MAX} characters.`;
  if (!NAME_PATTERN.test(name)) return "Letters, digits and . _ : - only, starting with a letter or digit.";
  if (RESERVED_NAMES.includes(name)) return `"${name}" is reserved.`;
  return null;
}

/** What is wrong with a template before the API is asked, or null. The API checks that it renders. */
export function templateProblem(template: string): string | null {
  if (!template.trim()) return "The template is empty.";
  if (template.length > TEMPLATE_MAX) return `The template has ${template.length.toLocaleString()} characters; at most ${TEMPLATE_MAX.toLocaleString()}.`;
  return null;
}

/** "{{ agent.id }}" for a field's name: what the field list inserts. */
export function fieldInsert(field: string): string {
  return `{{ ${field} }}`;
}
