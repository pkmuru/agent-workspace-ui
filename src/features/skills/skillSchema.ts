import { z } from "zod";

/*
 * What agent-workspace-api returns for skills. Envelopes are camelCase; a SkillSpec (the draft, a
 * bundle) is snake_case JSON, though today all its keys are single words.
 */

/**
 * A skill as it is edited and published: SKILL.md's parts, supporting text files by path, and the
 * tools it uses (the names the agent sees; informational, not checked against the tool catalog).
 */
export const SkillSpecSchema = z.object({
  name: z.string(),
  description: z.string(),
  instructions: z.string(),
  files: z.record(z.string(), z.string()).default({}),
  tools: z.array(z.string()).default([]),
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
  /** The draft's linked tools. */
  tools: z.array(z.string()).default([]),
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

/** A deleted skill that was published once: its revisions stay, so it can be restored. */
export const DeletedSkillSchema = z.object({
  name: z.string(),
  description: z.string(),
  lastRevision: z.number().int(),
  publishedByName: z.string().nullable(),
  publishedAt: z.string(),
});
export type DeletedSkill = z.infer<typeof DeletedSkillSchema>;

/** GET /api/skills/deleted, by name. */
export const DeletedSkillListSchema = z.object({ items: z.array(DeletedSkillSchema) });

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

/** A tool of the tool catalog, as the skill editor needs it: what is published, else the draft. */
export interface CatalogTool {
  /** The name the agent sees: `<group>_<name>`. */
  name: string;
  /** What the tool does: the spec's own description, without its sections. */
  description: string;
  /** When the agent must not use it (the tool spec's field). */
  not_for?: string;
  /** The description as the agent reads it, written by the API: the description with its sections. */
  agentDescription: string;
  enabled: boolean;
  state: SkillState;
}

const CatalogToolSpecSchema = z.object({ description: z.string().default(""), not_for: z.string().default(""), enabled: z.boolean().default(true) });

/** GET /api/catalog/tools, reduced to what CatalogTool holds. */
export const CatalogToolListSchema = z.object({
  items: z.array(z.object({
    name: z.string(),
    state: SkillStateSchema,
    draft: CatalogToolSpecSchema,
    published: CatalogToolSpecSchema.nullable(),
    agentDescription: z.string().nullable().default(null),
  })),
});

/**
 * POST /api/catalog/classification: how a skill's tools classify it. A skill has no action type or
 * sensitivity of its own: it is the highest of its tools. `unknown`: the tools that are not in the
 * catalog or do not say, so the classification may be higher than shown.
 */
export const ClassificationSchema = z.object({
  actionType: z.string().nullable(),
  sensitivity: z.string().nullable(),
  unknown: z.array(z.string()),
});
export type Classification = z.infer<typeof ClassificationSchema>;

/** GET /api/skills/published?agentId=: what an agent may load (used by the chat's skill picker). */
export const PublishedSkillsSchema = z.object({
  version: z.union([z.string(), z.number()]),
  items: z.array(z.object({ name: z.string(), description: z.string(), revision: z.number().int() })),
  defaultSkills: z.array(z.string()),
});
export type PublishedSkills = z.infer<typeof PublishedSkillsSchema>;
