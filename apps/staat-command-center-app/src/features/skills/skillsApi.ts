import { apiFetch } from "@/api/http";
import {
  type AgentSkillDefaults,
  AgentSkillDefaultsListSchema,
  AgentSkillDefaultsSchema,
  type CatalogTool,
  CatalogToolListSchema,
  type Classification,
  ClassificationSchema,
  type DeletedSkill,
  DeletedSkillListSchema,
  type PublishedSkills,
  PublishedSkillsSchema,
  type SkillEntry,
  SkillEntrySchema,
  SkillListSchema,
  type SkillRevision,
  type SkillRevisionInfo,
  SkillRevisionListSchema,
  SkillRevisionSchema,
  type SkillSpec,
  type SkillSummary,
} from "./skillSchema";

/*
 * The skills calls of agent-workspace-api. Every answer goes through its zod schema. Changes need
 * a catalog admin (403 with the reason otherwise); a 422 rejects with ApiError.problems.
 */

type GetToken = () => Promise<string | undefined>;

const send = (method: string, body?: unknown): RequestInit =>
  body === undefined
    ? { method }
    : { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };

const skillPath = (name: string) => `/api/skills/${encodeURIComponent(name)}`;
const agentPath = (agentId: string) => `/api/skills/agents/${encodeURIComponent(agentId)}`;

/** Every skill, by name, without instructions or files. */
export async function listSkills(getToken: GetToken, signal?: AbortSignal): Promise<SkillSummary[]> {
  return SkillListSchema.parse(await apiFetch<unknown>("/api/skills", getToken, { signal })).items;
}

/** Deleted skills that were published once, by name (a never-published skill leaves nothing). */
export async function listDeletedSkills(getToken: GetToken, signal?: AbortSignal): Promise<DeletedSkill[]> {
  return DeletedSkillListSchema.parse(await apiFetch<unknown>("/api/skills/deleted", getToken, { signal })).items;
}

/** One skill with its draft and published bundle; 404 rejects with "Skill not found.". */
export async function getSkill(name: string, getToken: GetToken, signal?: AbortSignal): Promise<SkillEntry> {
  return SkillEntrySchema.parse(await apiFetch<unknown>(skillPath(name), getToken, { signal }));
}

/** Creates or replaces the draft. Checks only shape and sizes, so a half-written draft saves. */
export async function saveSkill(spec: SkillSpec, getToken: GetToken): Promise<SkillEntry> {
  return SkillEntrySchema.parse(await apiFetch<unknown>(skillPath(spec.name), getToken, send("PUT", spec)));
}

/** Deletes the skill; its published revisions stay. */
export async function deleteSkill(name: string, getToken: GetToken): Promise<void> {
  await apiFetch<void>(skillPath(name), getToken, send("DELETE"));
}

/** Publishes the saved draft as a new revision; 422 lists every problem. */
export async function publishSkill(name: string, getToken: GetToken): Promise<SkillEntry> {
  return SkillEntrySchema.parse(await apiFetch<unknown>(`${skillPath(name)}/publish`, getToken, send("POST")));
}

/** Stops offering the skill to new conversations; the draft stays. */
export async function unpublishSkill(name: string, getToken: GetToken): Promise<SkillEntry> {
  return SkillEntrySchema.parse(await apiFetch<unknown>(`${skillPath(name)}/unpublish`, getToken, send("POST")));
}

/** The published revisions, newest first, without bundles; also of a deleted skill. */
export async function listRevisions(name: string, getToken: GetToken, signal?: AbortSignal): Promise<SkillRevisionInfo[]> {
  return SkillRevisionListSchema.parse(await apiFetch<unknown>(`${skillPath(name)}/revisions`, getToken, { signal })).items;
}

/** One revision with its bundle; 404 rejects with "Revision not found.". */
export async function getRevision(name: string, version: number, getToken: GetToken, signal?: AbortSignal): Promise<SkillRevision> {
  return SkillRevisionSchema.parse(await apiFetch<unknown>(`${skillPath(name)}/revisions/${version}`, getToken, { signal }));
}

/** That revision's bundle becomes the draft; publishing it is a separate step. */
export async function restoreRevision(name: string, version: number, getToken: GetToken): Promise<SkillEntry> {
  return SkillEntrySchema.parse(await apiFetch<unknown>(`${skillPath(name)}/revisions/${version}/restore`, getToken, send("POST")));
}

/** Every agent's default skills, by agent id. */
export async function listAgentDefaults(getToken: GetToken, signal?: AbortSignal): Promise<AgentSkillDefaults[]> {
  return AgentSkillDefaultsListSchema.parse(await apiFetch<unknown>("/api/skills/agents", getToken, { signal })).items;
}

/** Replaces an agent's default skills (in order); 422 names each unknown skill. */
export async function saveAgentDefaults(agentId: string, skills: string[], getToken: GetToken): Promise<AgentSkillDefaults> {
  return AgentSkillDefaultsSchema.parse(await apiFetch<unknown>(agentPath(agentId), getToken, send("PUT", { skills })));
}

/** Removes an agent's row: it then has no default skills. */
export async function deleteAgentDefaults(agentId: string, getToken: GetToken): Promise<void> {
  await apiFetch<void>(agentPath(agentId), getToken, send("DELETE"));
}

/** What an agent may load: the published skills (name, description, revision) and its defaults. */
export async function getPublishedSkills(agentId: string, getToken: GetToken, signal?: AbortSignal): Promise<PublishedSkills> {
  const params = new URLSearchParams({ agentId });
  return PublishedSkillsSchema.parse(await apiFetch<unknown>(`/api/skills/published?${params}`, getToken, { signal }));
}

/**
 * The tool catalog's tools (name, description, enabled, state), for linking them to skills: what
 * is published, else the draft. `agentDescription` is the API's; an API that does not send it
 * yet leaves the plain description.
 */
export async function listCatalogTools(getToken: GetToken, signal?: AbortSignal): Promise<CatalogTool[]> {
  const { items } = CatalogToolListSchema.parse(await apiFetch<unknown>("/api/catalog/tools", getToken, { signal }));
  return items.map(({ name, state, draft, published, agentDescription }) => {
    const spec = published ?? draft;
    return { name, state, ...spec, agentDescription: agentDescription ?? spec.description };
  });
}

/** How these tools classify a skill that links them: the highest action type and sensitivity among them. */
export async function classifyTools(tools: string[], getToken: GetToken, signal?: AbortSignal): Promise<Classification> {
  return ClassificationSchema.parse(await apiFetch<unknown>("/api/catalog/classification", getToken, { ...send("POST", { tools }), signal }));
}
