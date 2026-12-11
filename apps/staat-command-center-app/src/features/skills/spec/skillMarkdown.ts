import type { SkillSpec } from "@/features/skills/skillSchema";

/*
 * What the agent sees of a skill: the catalogue line every conversation gets, and the SKILL.md it
 * loads when it uses the skill. Pure, so it is unit-tested.
 */

/**
 * The assembled SKILL.md: front matter with name and description, then the instructions. The
 * description is written as a JSON string, which YAML reads as a double-quoted string, so any text
 * is safe; a valid name (lowercase letters, digits, hyphens) needs no quotes.
 */
export function skillMarkdown(spec: Pick<SkillSpec, "name" | "description" | "instructions">): string {
  return `---\nname: ${spec.name}\ndescription: ${JSON.stringify(spec.description)}\n---\n\n${spec.instructions}`;
}

/** The line every conversation sees in the list of skills. */
export function catalogueLine(spec: Pick<SkillSpec, "name" | "description">): string {
  return `${spec.name}: ${spec.description}`;
}

/**
 * A rough token count: about one token per 4 characters. Shown only until the model's tokenizer
 * has loaded (spec/tokenCount.ts), which gives the exact number.
 */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
