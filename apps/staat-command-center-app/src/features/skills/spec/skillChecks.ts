import type { CatalogTool, SkillSpec, SkillSummary } from "@/features/skills/skillSchema";

/*
 * Checks of a skill draft, run as the author types. Errors are the rules the API applies when it
 * publishes; warnings are hints that do not block publishing. Pure, so it is unit-tested.
 */

/** The API's limits (agent-workspace-api enforces them on save, 422). */
export const LIMITS = {
  name: 64,
  description: 1024,
  text: 100_000,
  files: 20,
  path: 200,
  agentSkills: 50,
  agentId: 128,
  /** Linked tools: how many, and a name's length. */
  tools: 20,
  toolName: 64,
  /** Hints: a description this long costs every conversation; instructions this long belong in files. */
  longDescription: 500,
  longInstructions: 20_000,
};

const NAME_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const RESERVED_NAMES = ["agents", "published", "deleted"];
const TOOL_NAME_PATTERN = /^[A-Za-z0-9_-]+$/;
const AGENT_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/;
/** A description that names its occasion: "Use when …", "Use it for …", "whenever …", "if the user …". */
const SAYS_WHEN = /\b(when|whenever|if|use (it|this|this skill) (for|to))\b/i;

/** What is wrong with a skill name, or null: the API's rule. */
export function nameProblem(name: string): string | null {
  if (!name) return "Enter a name.";
  if (name.length > LIMITS.name) return `At most ${LIMITS.name} characters.`;
  if (!NAME_PATTERN.test(name)) return "Lowercase letters and digits, words joined by single hyphens (kyc-checklist).";
  if (RESERVED_NAMES.includes(name)) return `"${name}" is reserved.`;
  return null;
}

/** What is wrong with an agent ID (Agent defaults, `?agentId=`), or null: the API's rule. */
export function agentIdProblem(id: string): string | null {
  if (!id) return "Enter an agent ID.";
  if (id.length > LIMITS.agentId) return `At most ${LIMITS.agentId} characters.`;
  if (!AGENT_ID_PATTERN.test(id)) return "Letters, digits and . _ : - only, starting with a letter or digit.";
  return null;
}

/** What is wrong with a linked tool's name, or null: the API's rule (not checked against the catalog). */
export function toolNameProblem(name: string): string | null {
  if (!name) return "Enter a tool name.";
  if (name.length > LIMITS.toolName) return `At most ${LIMITS.toolName} characters.`;
  if (!TOOL_NAME_PATTERN.test(name)) return "Letters, digits, _ and - only (contacts_search).";
  return null;
}

/** What is wrong with a supporting file's path, or null: the API's rule. */
export function pathProblem(path: string): string | null {
  if (!path) return "Enter a path.";
  if (path.length > LIMITS.path) return `At most ${LIMITS.path} characters.`;
  if (path.startsWith("/")) return "Use a relative path (references/api.md).";
  if (path.includes("\\")) return "Separate folders with /.";
  if (path.split("/").some((part) => part === "" || part === "." || part === "..")) return "No empty, . or .. part.";
  if (path === "SKILL.md") return "SKILL.md is the skill itself.";
  return null;
}

/** One problem with a draft. */
export interface SkillCheck {
  id: string;
  level: "error" | "warning";
  /**
   * Which part it is about: "name", "description", "tools", "instructions", "files" (the whole
   * set) or "files.<path>" (one file), as the API names fields in a 422.
   */
  field: string;
  message: string;
  /** A tool the hint offers to link ("Link it"). */
  link?: string;
}

/** The file a field names ("files.references/api.md" -> "references/api.md"), or null for SKILL.md's parts. */
export function fileOfField(field: string): string | null {
  return field.startsWith("files.") ? field.slice("files.".length) : null;
}

/** A file name with a text extension (also used to accept uploads). */
export const TEXT_FILE = /\.(md|markdown|txt|json|ya?ml|csv|tsv|xml|html?|py|js|ts|sh|sql|toml|ini)$/i;

/**
 * The files the instructions point at: relative markdown links (`[api](references/api.md)`) and
 * backticked paths (`` `templates/reply.md` ``). URLs, anchors and absolute paths are not files.
 */
export function referencedPaths(instructions: string): string[] {
  const found = new Set<string>();
  const add = (raw: string) => {
    const path = raw.split("#")[0].replace(/^\.\//, "");
    if (!path || /^[a-z][a-z0-9+.-]*:/i.test(path) || path.startsWith("/")) return;
    found.add(path);
  };
  for (const [, target] of instructions.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) add(target);
  for (const [, code] of instructions.matchAll(/`([^`\s]+)`/g)) {
    if (code.includes("/") || TEXT_FILE.test(code)) add(code);
  }
  return [...found];
}

/** The backticked words of a text (`contacts_search`), each once. */
export function backticked(text: string): string[] {
  return [...new Set([...text.matchAll(/`([^`\s]+)`/g)].map((m) => m[1]))];
}

/** What the checks compare a draft with; a list that has not loaded yet is left out. */
export interface KnownNames {
  /** The tool catalog's tools. */
  tools?: CatalogTool[];
  /** Every skill. */
  skills?: SkillSummary[];
}

/** Every check of a draft, errors first. Hints about the catalog and other skills need `known`. */
export function skillChecks(spec: SkillSpec, known: KnownNames = {}): SkillCheck[] {
  const errors: SkillCheck[] = [];
  const warnings: SkillCheck[] = [];
  const error = (id: string, field: string, message: string) => errors.push({ id, level: "error", field, message });
  const warn = (id: string, field: string, message: string, link?: string) => warnings.push({ id, level: "warning", field, message, link });

  const name = nameProblem(spec.name);
  if (name) error("name", "name", `Name: ${name}`);

  if (!spec.description.trim()) error("description-empty", "description", "The description is empty: agents choose a skill by it.");
  else if (spec.description.length > LIMITS.description) error("description-long", "description", `The description has ${spec.description.length.toLocaleString()} characters; at most ${LIMITS.description.toLocaleString()}.`);
  else if (spec.description.length > LIMITS.longDescription) warn("description-hint", "description", `The description has ${spec.description.length.toLocaleString()} characters. It is in every conversation's context: keep it short.`);
  // A skill has no "use when" field: the description is the only text an agent matches a request against.
  if (spec.description.trim() && !SAYS_WHEN.test(spec.description)) {
    warn("description-when", "description", 'The description does not say when to use the skill ("Use when the user asks to …"). Agents choose a skill by this text alone.');
  }

  if (!spec.instructions.trim()) error("instructions-empty", "instructions", "The instructions are empty.");
  else if (spec.instructions.length > LIMITS.text) error("instructions-long", "instructions", `The instructions have ${spec.instructions.length.toLocaleString()} characters; at most ${LIMITS.text.toLocaleString()}.`);
  else if (spec.instructions.length > LIMITS.longInstructions) warn("instructions-hint", "instructions", `The instructions have ${spec.instructions.length.toLocaleString()} characters. Move detail into a file the agent reads when it needs it.`);

  const paths = Object.keys(spec.files).sort();
  if (paths.length > LIMITS.files) error("files-count", "files", `${paths.length} files; at most ${LIMITS.files}.`);
  for (const path of paths) {
    const problem = pathProblem(path);
    if (problem) error(`path:${path}`, `files.${path}`, `${path}: ${problem}`);
    const length = spec.files[path].length;
    if (length > LIMITS.text) error(`file-long:${path}`, `files.${path}`, `${path} has ${length.toLocaleString()} characters; at most ${LIMITS.text.toLocaleString()}.`);
  }

  const referenced = referencedPaths(spec.instructions);
  for (const path of referenced) {
    if (!(path in spec.files)) warn(`missing:${path}`, "instructions", `${path} is linked but not in the files.`);
  }
  for (const path of paths) {
    if (!spec.instructions.includes(path)) warn(`unused:${path}`, `files.${path}`, `The instructions never mention ${path}, so the agent may never read it.`);
  }

  // Linked tools: the API's rules, then hints.
  if (spec.tools.length > LIMITS.tools) error("tools-count", "tools", `${spec.tools.length} tools linked; at most ${LIMITS.tools}.`);
  const linked = new Set<string>();
  for (const tool of spec.tools) {
    const problem = toolNameProblem(tool);
    if (problem) error(`tool:${tool}`, "tools", `Tool ${tool || "(empty)"}: ${problem}`);
    else if (linked.has(tool)) error(`tool-twice:${tool}`, "tools", `${tool} is linked twice.`);
    linked.add(tool);
  }
  for (const tool of linked) {
    if (!spec.instructions.includes(tool)) warn(`tool-unmentioned:${tool}`, "tools", `\`${tool}\` is linked but the instructions never mention it, so the model may not know when to use it.`);
  }
  const mentioned = backticked(spec.instructions);
  if (known.tools) {
    const catalog = new Map(known.tools.map((t) => [t.name, t]));
    for (const tool of linked) {
      const entry = catalog.get(tool);
      if (!entry || entry.state === "draft") warn(`tool-unknown:${tool}`, "tools", `\`${tool}\` is not a published tool in the tool catalog. Fine if it is one of the MCP server's own tools.`);
      else if (!entry.enabled) warn(`tool-disabled:${tool}`, "tools", `\`${tool}\` is disabled in the tool catalog: agents don't get it.`);
    }
    for (const name of mentioned) {
      if (catalog.has(name) && !linked.has(name)) warn(`tool-unlinked:${name}`, "instructions", `The instructions mention \`${name}\` but don't link it.`, name);
    }
  }
  if (known.skills) {
    const drafts = new Set(known.skills.filter((s) => s.state === "draft").map((s) => s.name));
    for (const name of mentioned) {
      if (drafts.has(name) && name !== spec.name) warn(`skill-unpublished:${name}`, "instructions", `The instructions mention the skill \`${name}\`, which is not published: the agent can't load it.`);
    }
  }

  return [...errors, ...warnings];
}
