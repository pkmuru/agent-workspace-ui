import { z } from "zod";

/*
 * What agent-workspace-api says about the agents' prompt: the part of an agent's system prompt
 * that is about its tools and skills. The API writes that text from a template when an agent
 * asks for it; here admins edit the templates. Fields are camelCase, as in the rest of our API.
 */

/** The template that serves every agent without one of its own. */
export const DEFAULT_PROMPT = "default";
/** The API's limit for a template (422 on save). */
export const TEMPLATE_MAX = 20_000;

/** One agent's template. `name` is the agent's id as it sends it (agentId), or "default". */
export const PromptSpecSchema = z.object({
  name: z.string(),
  template: z.string().default(""),
});
export type PromptSpec = z.infer<typeof PromptSpecSchema>;

/** A stored template: the draft and what is published. */
export const PromptEntrySchema = z.object({
  name: z.string(),
  draft: PromptSpecSchema,
  published: PromptSpecSchema.nullable(),
  state: z.enum(["draft", "published", "changed"]),
  /** Entra object id of the admin who saved the draft. */
  updatedBy: z.string(),
  /** Their display name at the time; may be empty. */
  updatedByName: z.string(),
  updatedAt: z.string(),
  publishedBy: z.string().nullable(),
  publishedByName: z.string().nullable(),
  publishedAt: z.string().nullable(),
});
export type PromptEntry = z.infer<typeof PromptEntrySchema>;

/** GET /api/prompts: the stored templates, the built-in one, and what a template may use. */
export const PromptListSchema = z.object({
  items: z.array(PromptEntrySchema),
  /** Writes an agent's prompt while neither the agent nor "default" has a published template. */
  builtinTemplate: z.string(),
  /** A name a template may use, and what it holds. */
  fields: z.record(z.string(), z.string()),
});
export type PromptList = z.infer<typeof PromptListSchema>;

/** One published version of a template. */
export const PromptRevisionSchema = z.object({
  version: z.number().int(),
  spec: PromptSpecSchema,
  publishedBy: z.string(),
  /** Display name at the time; may be empty. */
  publishedByName: z.string(),
  publishedAt: z.string(),
});
export type PromptRevision = z.infer<typeof PromptRevisionSchema>;

/** Newest first. */
export const PromptRevisionListSchema = z.object({ items: z.array(PromptRevisionSchema) });

/**
 * POST /api/prompts/preview: a template as text, on the tools and skills as they are published
 * now. `problems` is what publishing would refuse; `text` is empty then.
 */
export const PromptPreviewSchema = z.object({
  text: z.string(),
  length: z.number(),
  /** The most characters a template may produce. */
  limit: z.number(),
  problems: z.array(z.object({ field: z.string(), message: z.string() })),
});
export type PromptPreview = z.infer<typeof PromptPreviewSchema>;
