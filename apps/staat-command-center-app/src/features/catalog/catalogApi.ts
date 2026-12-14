import { ApiError, errorFromResponse } from "@staat-app/api-client/http";
import { apiFetch } from "@/api/http";
import { config } from "@/config";
import {
  type BackendSpec,
  type CatalogAccess,
  CatalogAccessSchema,
  type CatalogEntry,
  CatalogEntryListSchema,
  CatalogEntrySchema,
  type CatalogKind,
  type CatalogOptions,
  CatalogOptionsSchema,
  type CatalogRevision,
  CatalogRevisionListSchema,
  type OpenApiOperations,
  OpenApiOperationsSchema,
  type OpenApiTool,
  OpenApiToolSchema,
  type PublishedCatalog,
  PublishedCatalogSchema,
  type SkillLink,
  SkillLinkListSchema,
  type ToolCheck,
  ToolCheckSchema,
  type ToolSpec,
} from "@/features/catalog/spec/catalogSchema";

type GetToken = () => Promise<string | undefined>;

const send = (method: string, body?: unknown): RequestInit =>
  body === undefined
    ? { method }
    : { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };

const entryPath = (kind: CatalogKind, name: string) => `/api/catalog/${kind}/${encodeURIComponent(name)}`;

export async function listEntries(kind: CatalogKind, getToken: GetToken, signal?: AbortSignal): Promise<CatalogEntry[]> {
  return CatalogEntryListSchema.parse(await apiFetch<unknown>(`/api/catalog/${kind}`, getToken, { signal })).items;
}

export async function getEntry(kind: CatalogKind, name: string, getToken: GetToken, signal?: AbortSignal): Promise<CatalogEntry> {
  return CatalogEntrySchema.parse(await apiFetch<unknown>(entryPath(kind, name), getToken, { signal }));
}

/**
 * Saves the draft (creates the entry when it is new). A tool's catalog name is `<group>_<name>`.
 * 422 rejects with ApiError.problems from FastAPI's body validation.
 */
export async function saveDraft(kind: "backends", name: string, spec: BackendSpec | Record<string, unknown>, getToken: GetToken): Promise<CatalogEntry>;
export async function saveDraft(kind: "tools", name: string, spec: ToolSpec | Record<string, unknown>, getToken: GetToken): Promise<CatalogEntry>;
export async function saveDraft(kind: CatalogKind, name: string, spec: Record<string, unknown>, getToken: GetToken): Promise<CatalogEntry>;
export async function saveDraft(kind: CatalogKind, name: string, spec: Record<string, unknown>, getToken: GetToken): Promise<CatalogEntry> {
  return CatalogEntrySchema.parse(await apiFetch<unknown>(entryPath(kind, name), getToken, send("PUT", spec)));
}

/** 409 (a tool uses this backend or app) rejects with the server's message. */
export async function deleteEntry(kind: CatalogKind, name: string, getToken: GetToken): Promise<void> {
  await apiFetch<void>(entryPath(kind, name), getToken, send("DELETE"));
}

/** Publishes the saved draft. 422 rejects with every problem in ApiError.problems ({field, message}). */
export async function publishEntry(kind: CatalogKind, name: string, getToken: GetToken): Promise<CatalogEntry> {
  return CatalogEntrySchema.parse(await apiFetch<unknown>(`${entryPath(kind, name)}/publish`, getToken, send("POST")));
}

/** 409 (a published tool uses this backend) rejects with the server's message. */
export async function unpublishEntry(kind: CatalogKind, name: string, getToken: GetToken): Promise<CatalogEntry> {
  return CatalogEntrySchema.parse(await apiFetch<unknown>(`${entryPath(kind, name)}/unpublish`, getToken, send("POST")));
}

/** Newest first; also of a deleted entry. */
export async function listRevisions(kind: CatalogKind, name: string, getToken: GetToken, signal?: AbortSignal): Promise<CatalogRevision[]> {
  return CatalogRevisionListSchema.parse(await apiFetch<unknown>(`${entryPath(kind, name)}/revisions`, getToken, { signal })).items;
}

/** That revision becomes the draft; publishing it is a separate step. */
export async function restoreRevision(kind: CatalogKind, name: string, version: number, getToken: GetToken): Promise<CatalogEntry> {
  const path = `${entryPath(kind, name)}/revisions/${version}/restore`;
  return CatalogEntrySchema.parse(await apiFetch<unknown>(path, getToken, send("POST")));
}

/** Every skill with the tools it links, for a tool's "Used by skills" (the catalog's own call, not features/skills). */
export async function listSkillLinks(getToken: GetToken, signal?: AbortSignal): Promise<SkillLink[]> {
  return SkillLinkListSchema.parse(await apiFetch<unknown>("/api/skills", getToken, { signal })).items;
}

/**
 * A tool draft as the API sees it: the tool as the MCP server would get it (the description the
 * agent reads included) and what publishing would refuse. Nothing is stored. A draft the API
 * cannot read at all (a field that could not be saved) rejects with 422 and ApiError.problems.
 */
export async function checkTool(spec: Record<string, unknown>, getToken: GetToken, signal?: AbortSignal): Promise<ToolCheck> {
  return ToolCheckSchema.parse(await apiFetch<unknown>("/api/catalog/tools/check", getToken, { ...send("POST", spec), signal }));
}

/** The choices of a tool's action type and sensitivity. */
export async function getOptions(getToken: GetToken, signal?: AbortSignal): Promise<CatalogOptions> {
  return CatalogOptionsSchema.parse(await apiFetch<unknown>("/api/catalog/options", getToken, { signal }));
}

/** The register: every tool and skill the agents get, in the governance template's shape, as YAML or JSON text. */
export async function getRegister(format: "yaml" | "json", getToken: GetToken): Promise<string> {
  const token = await getToken();
  const response = await fetch(`${config.apiBaseUrl}/api/catalog/register?format=${format}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!response.ok) throw await errorFromResponse(response);
  return response.text();
}

/** What the MCP server gets (admins only): its `version` is what /health reports once it is live. */
export async function getPublished(getToken: GetToken, signal?: AbortSignal): Promise<PublishedCatalog> {
  return PublishedCatalogSchema.parse(await apiFetch<unknown>("/api/catalog/published", getToken, { signal }));
}

/**
 * The endpoints of an OpenAPI 3 spec (JSON or YAML text). The API reads it and stores nothing.
 * 422 rejects with the API's reason (not JSON/YAML, Swagger 2.0, too large, …).
 */
export async function listOpenApiOperations(spec: string, getToken: GetToken, signal?: AbortSignal): Promise<OpenApiOperations> {
  const init = { ...send("POST", { spec }), signal };
  return OpenApiOperationsSchema.parse(await apiFetch<unknown>("/api/catalog/openapi/operations", getToken, init));
}

/**
 * One endpoint (`operation`: its id, "GET /orders/{id}") as a tool spec that names `backend`.
 * The backend need not exist yet: a draft only names it; publishing checks it. Nothing is saved.
 */
export async function convertOpenApiOperation(spec: string, operation: string, backend: string, getToken: GetToken, signal?: AbortSignal): Promise<OpenApiTool> {
  const init = { ...send("POST", { spec, operation, backend }), signal };
  return OpenApiToolSchema.parse(await apiFetch<unknown>("/api/catalog/openapi/tool", getToken, init));
}

export interface CatalogAccessResult extends CatalogAccess {
  /** "api": GET /api/catalog/access answered. "missing": the API has no such route yet (read-only). */
  source: "api" | "missing";
}

/**
 * Whether the catalog pages are available and the user may change entries. Rejects when the
 * catalog cannot be read at all (the pages are then not offered).
 *
 * Asks GET /api/catalog/access. An API without that route (404) gets the pages read-only, once
 * reading the backends list shows the catalog is there. The API checks every change itself.
 */
export async function getCatalogAccess(getToken: GetToken, signal?: AbortSignal): Promise<CatalogAccessResult> {
  try {
    return { ...CatalogAccessSchema.parse(await apiFetch<unknown>("/api/catalog/access", getToken, { signal })), source: "api" };
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 404) throw error;
  }
  await apiFetch<unknown>("/api/catalog/backends", getToken, { signal });
  return { canEdit: false, reason: "This API has no GET /api/catalog/access yet, so the catalog is read-only here.", source: "missing" };
}
