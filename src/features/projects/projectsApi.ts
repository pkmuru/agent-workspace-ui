import { apiFetch } from "@/api/http";
import { type Project, ProjectListSchema, ProjectSchema } from "./projectSchema";

type GetToken = () => Promise<string | undefined>;

const send = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export async function listProjects(getAccessToken: GetToken, signal?: AbortSignal): Promise<Project[]> {
  return ProjectListSchema.parse(await apiFetch<unknown>("/api/projects", getAccessToken, { signal })).items;
}

export async function createProject(name: string, getAccessToken: GetToken): Promise<Project> {
  return ProjectSchema.parse(await apiFetch<unknown>("/api/projects", getAccessToken, send("POST", { name })));
}

export async function renameProject(id: string, name: string, getAccessToken: GetToken): Promise<Project> {
  const path = `/api/projects/${encodeURIComponent(id)}`;
  return ProjectSchema.parse(await apiFetch<unknown>(path, getAccessToken, send("PATCH", { name })));
}

/** Deletes the project only; its chats go back to the ungrouped list. */
export async function deleteProject(id: string, getAccessToken: GetToken): Promise<void> {
  await apiFetch<void>(`/api/projects/${encodeURIComponent(id)}`, getAccessToken, { method: "DELETE" });
}

/** Moves a chat into a project (out of any other), or out of its project with `null`. */
export async function setThreadProject(threadId: string, projectId: string | null, getAccessToken: GetToken): Promise<void> {
  await apiFetch<void>(`/api/threads/${encodeURIComponent(threadId)}/project`, getAccessToken, send("PUT", { projectId }));
}
