import { z } from "zod";

/*
 * The tool catalog (agent-workspace-api: app/schemas.py, app/api/routes/catalog.py) and the MCP
 * server's catalog routes (staat-mcp: catalog/tool.py, app.py).
 *
 * The specs (BackendSpec, ToolSpec, AppSpec) keep the API's snake_case names: they are the contract with
 * the MCP server. Everything around them (CatalogEntry, revisions) is camelCase like the rest of
 * our API. Spec objects are loose: a field this app does not know yet is kept, never dropped.
 */

export const CATALOG_NAME = /^[a-z][a-z0-9_]*$/;
/** Many agents accept tool names up to 64 characters (the API's TOOL_NAME_MAX). */
export const TOOL_NAME_MAX = 64;
/** The API's limits on a tool's text (it refuses more on save). */
export const DESCRIPTION_MAX = 4_000;
/** Each section of the description (Use when, Not for, Prerequisites, Returns). */
export const TOOL_SECTION_MAX = 1_000;
/** The sections, in the order the API joins them into the description the agent reads. */
export const TOOL_TEXT_SECTIONS = ["use_when", "not_for", "prerequisites", "output"] as const;
export type ToolTextSection = (typeof TOOL_TEXT_SECTIONS)[number];
/** What a tool does to the world, lowest first (the API's ACTION_TYPES). */
export const ACTION_TYPES = ["READ", "PREPARE", "ACT"] as const;
export type ActionType = (typeof ACTION_TYPES)[number];
/** A whole tool or backend spec, as JSON. */
export const SPEC_JSON_MAX = 50_000;

/** An app's title and description: the API's limits. */
export const APP_TITLE_MAX = 100;
export const APP_DESCRIPTION_MAX = 1_024;
/** Where the chat shows an app at first: in the conversation, or in the panel beside it. */
export const APP_DISPLAYS = ["inline", "drawer"] as const;
/** The most tools an app's page may call (the API's limit). */
export const APP_TOOLS_MAX = 20;

/** apps: the App catalog (MCP apps: pages a tool opens in hosts that show them); the others: the Tool catalog. */
export type CatalogKind = "backends" | "tools" | "apps";

export const BACKEND_AUTH = ["obo", "app", "passthrough", "api_key", "none"] as const;
export const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
export const SSE_DECODERS = ["text", "typed", "array"] as const;
export const SSE_PROGRESS = ["none", "text", "raw"] as const;

const Name = z.string().regex(CATALOG_NAME, "lowercase letters, digits and _, starting with a letter").max(64);
const Json: z.ZodType<unknown> = z.unknown();

export const BackendSpecSchema = z.looseObject({
  name: Name,
  base_url: z.string(),
  auth: z.enum(BACKEND_AUTH).default("obo"),
  scopes: z.array(z.string()).default([]),
  api_key_ref: z.string().default(""),
  api_key_header: z.string().default("X-Api-Key"),
  headers: z.record(z.string(), z.string()).default({}),
  timeout_seconds: z.number().positive().default(30),
  stream_idle_timeout_seconds: z.number().positive().default(120),
  stream_total_timeout_seconds: z.number().positive().default(300),
  endpoints: z.record(z.string(), z.string()).default({}),
  probe_path: z.string().default(""),
  enabled: z.boolean().default(true),
});
export type BackendSpec = z.infer<typeof BackendSpecSchema>;

export const SseSpecSchema = z.looseObject({
  decoder: z.enum(SSE_DECODERS),
  text_field: z.string().nullable().default(null),
  progress: z.enum(SSE_PROGRESS).default("text"),
});
export type SseSpec = z.infer<typeof SseSpecSchema>;

export const ErrorRuleSchema = z.looseObject({
  status: z.number().int().min(100).max(599),
  contains: z.string().nullable().default(null),
  message: z.string(),
});
export type ErrorRule = z.infer<typeof ErrorRuleSchema>;

export const ToolSpecSchema = z.looseObject({
  name: Name,
  group: Name,
  description: z.string(),
  /*
   * The sections: free text, one case per line. The API joins them into the description the
   * agent reads (POST /api/catalog/tools/check shows the result); this app never does.
   */
  use_when: z.string().default(""),
  not_for: z.string().default(""),
  prerequisites: z.string().default(""),
  output: z.string().default(""),
  /** The classification: for people, the register and the agents' prompt; not sent to the MCP server. */
  sensitivity: z.string().default(""),
  action_type: z.enum(ACTION_TYPES).nullable().default(null),
  annotations: z.record(z.string(), Json).default({}),
  enabled: z.boolean().default(true),
  input_schema: z.record(z.string(), Json).default({ type: "object", properties: {} }),
  /** Absent: the tool calls nothing and only opens its app (opensAppOnly). */
  backend: Name.optional(),
  /** Both only with a backend. */
  method: z.enum(HTTP_METHODS).optional(),
  path: z.string().optional(),
  mode: z.enum(["rest", "sse"]).default("rest"),
  sse: SseSpecSchema.nullable().default(null),
  query: z.record(z.string(), Json).nullable().default(null),
  body: Json.default(null),
  headers: z.record(z.string(), z.string()).nullable().default(null),
  select: z.string().nullable().default(null),
  errors: z.array(ErrorRuleSchema).default([]),
  /** The app (App catalog) that shows the tool's result; absent for none. Required without a backend. */
  app: Name.optional(),
});
export type ToolSpec = z.infer<typeof ToolSpecSchema>;

/**
 * A tool without a backend: it calls nothing. The MCP server answers its call with the arguments,
 * and the host shows them in the tool's app, which fetches what it shows itself. Its spec has no
 * `backend` key at all; an empty `backend` is a tool whose backend is not chosen yet.
 */
export function opensAppOnly(spec: Record<string, unknown>): boolean {
  return spec.backend === undefined || spec.backend === null;
}

/** The fields of a tool's call to its backend: a tool without a backend leaves them all empty. */
export const CALL_FIELDS = ["method", "path", "query", "body", "headers", "select", "errors", "sse", "mode"] as const;

/** Whether a call field holds anything (mode "rest" is the default, so it counts as empty). */
export function callFieldFilled(spec: Record<string, unknown>, field: (typeof CALL_FIELDS)[number]): boolean {
  const value = spec[field];
  if (field === "mode") return value !== undefined && value !== "rest";
  if (value === undefined || value === null) return false;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "object") return Object.keys(value).length > 0;
  return true;
}

/** A tool without a backend: no backend, and every call field empty (undefined: left out of the JSON). */
export const NO_CALL = { backend: undefined, method: undefined, path: undefined, mode: "rest", sse: null, query: null, body: null, headers: null, select: null, errors: [] } as const;

/**
 * An MCP app: a page that staat-mcp-apps builds, at `html_url`. The MCP server serves it as the
 * resource `ui://staat/<name>` (appResource.ts) and names it on the tools that name the app.
 */
export const AppSpecSchema = z.looseObject({
  name: Name,
  title: z.string(),
  description: z.string().default(""),
  html_url: z.string(),
  enabled: z.boolean().default(true),
  /** Where the chat shows it at first; absent: inline (the API leaves the default out). */
  display: z.enum(APP_DISPLAYS).optional(),
  /** The tools its page may call through the chat, as the user; absent: none (the API leaves it out when empty). */
  tools: z.array(Name).max(APP_TOOLS_MAX).optional(),
});
export type AppSpec = z.infer<typeof AppSpecSchema>;

export type CatalogState = "draft" | "published" | "changed";

/** A backend, tool or app as the admins see it: the draft and what is published. */
export const CatalogEntrySchema = z.object({
  name: z.string(),
  draft: z.record(z.string(), Json),
  published: z.record(z.string(), Json).nullable(),
  state: z.enum(["draft", "published", "changed"]),
  /** Entra object id of the admin who saved the draft. */
  updatedBy: z.string(),
  /** Their display name at the time; may be empty. */
  updatedByName: z.string(),
  updatedAt: z.string(),
  publishedBy: z.string().nullable(),
  /** null while not published. */
  publishedByName: z.string().nullable(),
  publishedAt: z.string().nullable(),
  /** A tool's description as the agent reads it (of what is published, else of the draft); null for a backend. */
  agentDescription: z.string().nullable().default(null),
});
export type CatalogEntry = z.infer<typeof CatalogEntrySchema>;

/** One thing publishing would refuse. `field` is empty when it is about the whole spec. */
export const ProblemSchema = z.object({ field: z.string(), message: z.string() });

/**
 * POST /api/catalog/tools/check: a draft as the API sees it. `served` is the tool as the MCP
 * server runs it (its description is the finished text the agent reads); `problems` is what
 * publishing would refuse.
 */
export const ToolCheckSchema = z.object({
  served: z.record(z.string(), Json),
  descriptionLength: z.number(),
  descriptionLimit: z.number(),
  problems: z.array(ProblemSchema),
});
export type ToolCheck = z.infer<typeof ToolCheckSchema>;

/** GET /api/catalog/options: the choices of the classification fields, lowest first. */
/** A context variable: "${context.<name>}" in a template, filled in by the MCP server from the user's token. */
export const ContextVariableSchema = z.object({ name: z.string(), description: z.string() });
export type ContextVariable = z.infer<typeof ContextVariableSchema>;

export const CatalogOptionsSchema = z.object({
  actionTypes: z.array(z.string()),
  sensitivityLevels: z.array(z.string()),
  descriptionLimit: z.number(),
  /** Missing from an API older than context variables. */
  contextVariables: z.array(ContextVariableSchema).default([]),
});
export type CatalogOptions = z.infer<typeof CatalogOptionsSchema>;

export const CatalogEntryListSchema = z.object({ items: z.array(CatalogEntrySchema) });

/** A skill as the catalog sees it (GET /api/skills): its state and the tools it links. */
export const SkillLinkSchema = z.object({
  name: z.string(),
  state: z.enum(["draft", "published", "changed"]),
  tools: z.array(z.string()).default([]),
});
export type SkillLink = z.infer<typeof SkillLinkSchema>;

/** GET /api/skills, reduced to SkillLink. */
export const SkillLinkListSchema = z.object({ items: z.array(SkillLinkSchema) });

export const CatalogRevisionSchema = z.object({
  version: z.number().int(),
  spec: z.record(z.string(), Json),
  publishedBy: z.string(),
  /** Display name at the time; may be empty. */
  publishedByName: z.string(),
  publishedAt: z.string(),
});
export type CatalogRevision = z.infer<typeof CatalogRevisionSchema>;

/** Newest first. */
export const CatalogRevisionListSchema = z.object({ items: z.array(CatalogRevisionSchema) });

/** GET /api/catalog/published: what the MCP server serves (admins may read it too). */
export const PublishedCatalogSchema = z.object({
  version: z.string(),
  backends: z.array(z.record(z.string(), Json)),
  tools: z.array(z.record(z.string(), Json)),
  /** Missing from an API older than the App catalog. */
  apps: z.array(z.record(z.string(), Json)).default([]),
});
export type PublishedCatalog = z.infer<typeof PublishedCatalogSchema>;

/**
 * GET /api/catalog/access: `{canEdit, reason}` (camelCase like the rest of our API; `can_edit`
 * is read too). `reason` says why not, with the same text as the 403 of an edit.
 */
export const CatalogAccessSchema = z
  .object({ can_edit: z.boolean().optional(), canEdit: z.boolean().optional(), reason: z.string().nullable().optional() })
  .transform((value) => ({ canEdit: value.canEdit ?? value.can_edit ?? false, reason: value.reason ?? null }));
export type CatalogAccess = z.infer<typeof CatalogAccessSchema>;

// ---- OpenAPI import (our API reads the spec and converts one endpoint; nothing is stored) ----

/** One endpoint of the spec. `unsupported` says why it cannot become a tool (e.g. a multipart body). */
export const OpenApiOperationSchema = z.object({
  /** "GET /orders/{id}": what POST /api/catalog/openapi/tool takes as `operation`. */
  id: z.string(),
  method: z.string(),
  path: z.string(),
  operationId: z.string().nullable().default(null),
  summary: z.string().nullable().default(null),
  tags: z.array(z.string()).default([]),
  deprecated: z.boolean().default(false),
  /** `<group>_<name>` the tool would get. */
  toolName: z.string(),
  unsupported: z.string().nullable().default(null),
});
export type OpenApiOperation = z.infer<typeof OpenApiOperationSchema>;

/** POST /api/catalog/openapi/operations. `server` and `security` are hints for the backend. */
export const OpenApiOperationsSchema = z.object({
  title: z.string(),
  version: z.string(),
  server: z.string().nullable().default(null),
  security: z.array(z.string()).default([]),
  suggestedBackend: z.string(),
  operations: z.array(OpenApiOperationSchema),
});
export type OpenApiOperations = z.infer<typeof OpenApiOperationsSchema>;

/** POST /api/catalog/openapi/tool: one endpoint as a tool spec, ready to save as a draft. */
export const OpenApiToolSchema = z.object({
  tool: ToolSpecSchema,
  warnings: z.array(z.string()).default([]),
});
export type OpenApiTool = z.infer<typeof OpenApiToolSchema>;

// ---- MCP server ----------------------------------------------------------------------------

/** GET {mcpServerUrl}/health. `catalog` is there only when the server has catalog.enabled. */
export const McpHealthSchema = z.object({
  status: z.string(),
  name: z.string().optional(),
  version: z.string().optional(),
  catalog: z
    .object({
      state: z.enum(["starting", "ok", "unavailable"]).or(z.string()),
      version: z.string().nullable(),
      tools: z.number(),
      checked_at: z.string().nullable(),
    })
    .optional(),
});
export type McpHealth = z.infer<typeof McpHealthSchema>;

export const SseEventSchema = z.object({
  event: z.string().nullable().optional(),
  data: z.string(),
  id: z.string().nullable().optional(),
});
export type SseEvent = z.infer<typeof SseEventSchema>;

export const TestTraceSchema = z.object({
  method: z.string().nullable(),
  url: z.string().nullable(),
  request_headers: z.record(z.string(), z.string()).nullable(),
  request_body: z.string().nullable(),
  status: z.number().nullable(),
  response_body: z.string().nullable().optional(),
  sse_events: z.array(SseEventSchema).optional(),
  duration_ms: z.number().optional(),
});
export type TestTrace = z.infer<typeof TestTraceSchema>;

/**
 * POST {mcpServerUrl}/catalog/test. 200 for every run (`ok` says whether the tool succeeded);
 * 401, 403 (no GPN claim, or not in the MCP server's catalog.admin_users) and 422 have `ok: false`, `error` and (422) `problems`, without a trace.
 */
export const TestResponseSchema = z.object({
  ok: z.boolean(),
  result: Json.optional(),
  error: z.string().nullable().optional(),
  request_id: z.string().optional(),
  trace: TestTraceSchema.optional(),
  problems: z.array(z.string()).optional(),
  /** 403 only: "no_gpn_claim" or "not_admin_user". */
  reason: z.string().optional(),
});
export type TestResponse = z.infer<typeof TestResponseSchema>;
