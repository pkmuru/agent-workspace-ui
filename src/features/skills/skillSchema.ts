import { z } from "zod";

/*
 * What agent-workspace-api returns for skills. Envelopes are camelCase; a SkillSpec (the draft, a
 * bundle) is snake_case JSON, though today all its keys are single words.
 */

/** A skill as it is edited and published: SKILL.md's parts plus supporting text files by path. */
export const SkillSpecSchema = z.object({
  name: z.string(),
  description: z.string(),
  instructions: z.string(),
  files: z.record(z.string(), z.string()).default({}),
});
export type SkillSpec = z.infer<typeof SkillSpecSchema>;

/** Where a skill stands: never published, published as it is, or published with draft changes. */
export const SkillStateSchema = z.enum(["draft", "published", "changed"]);
export type SkillState = z.infer<typeof SkillStateSchema>;

/** A skill in the list (no instructions or files). */
export const SkillSummarySchema = z.object({
  name: z.string(),
  description: z.string(),
  state: SkillStateSchema,
  publishedRevision: z.number().int().nullable(),
  /** Entra object id of the admin who saved the draft. */
  updatedBy: z.string(),
  /** Their display name at the time; may be empty. */
  updatedByName: z.string().nullable(),
  updatedAt: z.string(),
  publishedBy: z.string().nullable(),
  publishedByName: z.string().nullable(),
  publishedAt: z.string().nullable(),
});
export type SkillSummary = z.infer<typeof SkillSummarySchema>;

/** GET /api/skills. */
export const SkillListSchema = z.object({ items: z.array(SkillSummarySchema) });

/** One skill with its draft and what is published. */
export const SkillEntrySchema = SkillSummarySchema.extend({
  draft: SkillSpecSchema,
  published: SkillSpecSchema.nullable(),
});
export type SkillEntry = z.infer<typeof SkillEntrySchema>;

/** A published revision without its bundle. */
export const SkillRevisionInfoSchema = z.object({
  version: z.number().int(),
  publishedBy: z.string(),
  publishedByName: z.string().nullable(),
  publishedAt: z.string(),
});
export type SkillRevisionInfo = z.infer<typeof SkillRevisionInfoSchema>;

/** Newest first. */
export const SkillRevisionListSchema = z.object({ items: z.array(SkillRevisionInfoSchema) });

/** One published revision with its bundle. */
export const SkillRevisionSchema = SkillRevisionInfoSchema.extend({
  name: z.string(),
  bundle: SkillSpecSchema,
});
export type SkillRevision = z.infer<typeof SkillRevisionSchema>;

/** The skills an agent lists by default, in order. */
export const AgentSkillDefaultsSchema = z.object({
  agentId: z.string(),
  skills: z.array(z.string()),
  updatedBy: z.string(),
  updatedByName: z.string().nullable(),
  updatedAt: z.string(),
});
export type AgentSkillDefaults = z.infer<typeof AgentSkillDefaultsSchema>;

/** GET /api/skills/agents. */
export const AgentSkillDefaultsListSchema = z.object({ items: z.array(AgentSkillDefaultsSchema) });

/** GET /api/skills/published?agentId=: what an agent may load (used by the chat's skill picker). */
export const PublishedSkillsSchema = z.object({
  version: z.union([z.string(), z.number()]),
  items: z.array(z.object({ name: z.string(), description: z.string(), revision: z.number().int() })),
  defaultSkills: z.array(z.string()),
});
export type PublishedSkills = z.infer<typeof PublishedSkillsSchema>;
