import { apiFetch } from "@/api/http";
import {
  type PromptEntry,
  PromptEntrySchema,
  type PromptList,
  PromptListSchema,
  type PromptPreview,
  PromptPreviewSchema,
  type PromptRevision,
  PromptRevisionListSchema,
  type PromptSpec,
} from "./promptSchema";

/*
 * The prompt calls of agent-workspace-api. Every answer goes through its zod schema. Reading
 * needs a signed-in user; the preview and every change need a catalog admin (403 with the reason
 * otherwise); a 422 rejects with ApiError.problems.
 */

type GetToken = () => Promise<string | undefined>;

const send = (method: string, body?: unknown): RequestInit =>
  body === undefined
    ? { method }
    : { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };

const promptPath = (name: string) => `/api/prompts/${encodeURIComponent(name)}`;

/** Every stored template with its draft, the built-in template, and the fields a template may use. */
export async function listPrompts(getToken: GetToken, signal?: AbortSignal): Promise<PromptList> {
  return PromptListSchema.parse(await apiFetch<unknown>("/api/prompts", getToken, { signal }));
}

/** Creates the agent's template or replaces its draft; what is published stays. */
export async function savePrompt(spec: PromptSpec, getToken: GetToken): Promise<PromptEntry> {
  return PromptEntrySchema.parse(await apiFetch<unknown>(promptPath(spec.name), getToken, send("PUT", spec)));
}

/** Deletes the draft and what is published; the revisions stay. */
export async function deletePrompt(name: string, getToken: GetToken): Promise<void> {
  await apiFetch<void>(promptPath(name), getToken, send("DELETE"));
}

/** Makes the saved draft what the agent gets, as a new revision; 422 lists every problem. */
export async function publishPrompt(name: string, getToken: GetToken): Promise<PromptEntry> {
  return PromptEntrySchema.parse(await apiFetch<unknown>(`${promptPath(name)}/publish`, getToken, send("POST")));
}

/** The agent stops getting this template's text; the draft stays. */
export async function unpublishPrompt(name: string, getToken: GetToken): Promise<PromptEntry> {
  return PromptEntrySchema.parse(await apiFetch<unknown>(`${promptPath(name)}/unpublish`, getToken, send("POST")));
}

/** The published versions, newest first; also of a deleted template. */
export async function listRevisions(name: string, getToken: GetToken, signal?: AbortSignal): Promise<PromptRevision[]> {
  return PromptRevisionListSchema.parse(await apiFetch<unknown>(`${promptPath(name)}/revisions`, getToken, { signal })).items;
}

/** That revision becomes the draft (a deleted template comes back); publishing it is a separate step. */
export async function restoreRevision(name: string, version: number, getToken: GetToken): Promise<PromptEntry> {
  return PromptEntrySchema.parse(await apiFetch<unknown>(`${promptPath(name)}/revisions/${version}/restore`, getToken, send("POST")));
}

/**
 * The template as the text an agent would get now, with what publishing would refuse. Nothing is
 * stored. Without `skills` the text is written for the agent's default skills.
 */
export async function previewPrompt(template: string, agentId: string, getToken: GetToken, signal?: AbortSignal): Promise<PromptPreview> {
  return PromptPreviewSchema.parse(await apiFetch<unknown>("/api/prompts/preview", getToken, { ...send("POST", { template, agentId, skills: null }), signal }));
}
