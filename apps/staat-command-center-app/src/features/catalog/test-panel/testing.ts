import type { CallToolResult } from "@modelcontextprotocol/client";
import { ApiError } from "@staat-app/api-client/http";
/*
 * The Test panel's logic: an argument form from input_schema, remembered values, and what a
 * failed run means for the developer (what to do next).
 */
import { McpHttpError, McpNotConfiguredError, McpUnreachableError, type TestOutcome } from "@/features/catalog/mcpApi";
import type { TestResponse } from "@/features/catalog/spec/catalogSchema";
import { sameJson } from "@/features/catalog/spec/schemaProperties";

// ---- Arguments form ------------------------------------------------------------------------

export interface ArgField {
  name: string;
  /** json: anything the form cannot show as a simple input (arrays, objects, unions). */
  kind: "string" | "enum" | "number" | "integer" | "boolean" | "json";
  required: boolean;
  description: string;
  options: unknown[];
  /** The schema's examples, for the developer to pick from. */
  examples: unknown[];
  /** From the schema: default, else the first of examples. */
  suggested?: unknown;
}

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);

export function argFields(schema: unknown): ArgField[] {
  if (!isObject(schema) || !isObject(schema.properties)) return [];
  const required = new Set(Array.isArray(schema.required) ? schema.required : []);
  return Object.entries(schema.properties).map(([name, raw]) => {
    const prop = isObject(raw) ? raw : {};
    const type = prop.type;
    let kind: ArgField["kind"] = "json";
    if (Array.isArray(prop.enum) && prop.enum.length > 0 && prop.enum.every((v) => typeof v === "string" || typeof v === "number")) kind = "enum";
    else if (type === "string" || type === "number" || type === "integer" || type === "boolean") kind = type;
    const examples = Array.isArray(prop.examples) ? prop.examples : [];
    const suggested = "default" in prop ? prop.default : examples[0];
    return {
      name,
      kind,
      required: required.has(name),
      description: typeof prop.description === "string" ? prop.description : "",
      options: kind === "enum" ? (prop.enum as unknown[]) : [],
      examples,
      ...(suggested !== undefined ? { suggested } : {}),
    };
  });
}

const STORAGE_PREFIX = "agent-workspace.catalogTest.";

export function loadRememberedArgs(toolName: string): Record<string, unknown> | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + toolName);
    const value: unknown = raw ? JSON.parse(raw) : null;
    return isObject(value) ? value : null;
  } catch {
    return null;
  }
}

export function rememberArgs(toolName: string, args: Record<string, unknown>): void {
  try {
    window.localStorage.setItem(STORAGE_PREFIX + toolName, JSON.stringify(args));
  } catch {
    // Storage unavailable (private mode, full): only the pre-filling is lost.
  }
}

/** The form's first values: the last ones used for this tool, else the schema's defaults and examples. */
export function initialArgs(fields: ArgField[], remembered: Record<string, unknown> | null): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of fields) {
    if (remembered && Object.hasOwn(remembered, field.name)) out[field.name] = remembered[field.name];
    else if (field.suggested !== undefined) out[field.name] = field.suggested;
  }
  return out;
}

/** Of initialArgs, the values that came from the schema (not from the last run). */
export function seededArgs(fields: ArgField[], remembered: Record<string, unknown> | null): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of fields) {
    if (field.suggested !== undefined && !(remembered && Object.hasOwn(remembered, field.name))) out[field.name] = field.suggested;
  }
  return out;
}

/**
 * The form's values after the schema changed. `seeded` holds what the form filled in itself:
 * such a value follows the schema (a new example replaces the old one, a removed one clears
 * it) as long as the developer has not changed it. A value they typed stays, also an empty
 * one. Values of arguments that no longer exist are dropped.
 */
export function syncSuggested(
  values: Record<string, unknown>,
  seeded: Record<string, unknown>,
  fields: ArgField[],
): { values: Record<string, unknown>; seeded: Record<string, unknown>; changed: boolean } {
  const nextValues: Record<string, unknown> = {};
  const nextSeeded: Record<string, unknown> = {};
  for (const { name, suggested } of fields) {
    const untouched = Object.hasOwn(seeded, name) && sameJson(values[name], seeded[name]);
    if (Object.hasOwn(values, name) && !untouched) {
      nextValues[name] = values[name];
    } else if (suggested !== undefined) {
      nextValues[name] = suggested;
      nextSeeded[name] = suggested;
    }
  }
  return { values: nextValues, seeded: nextSeeded, changed: !sameJson(values, nextValues) };
}

/** The arguments to send: unset values (undefined, "") left out, as an agent would leave them out. */
export function argsToSend(values: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined && v !== ""));
}

// ---- What an app gets ------------------------------------------------------------------------

/**
 * What the MCP server answers a tool without a backend (staat-mcp catalog/tool.py): a line for the
 * agent, and the arguments as the JSON its app gets.
 */
export function appOnlyResult(title: string, args: Record<string, unknown>): CallToolResult {
  return {
    content: [{ type: "text", text: `Shown to the user in the app "${title}". What the app shows is not returned here.` }],
    structuredContent: args,
  };
}

/** A test run's result as a tool call's result: the JSON as text, and as the JSON an app gets when it is an object. */
export function toolCallResult(result: unknown): CallToolResult {
  return {
    content: [{ type: "text", text: typeof result === "string" ? result : JSON.stringify(result) }],
    ...(isObject(result) ? { structuredContent: result } : {}),
  };
}

// ---- What a run means ----------------------------------------------------------------------

export type NextStep =
  | { kind: "openBackend"; backend: string }
  | { kind: "signIn" }
  | { kind: "fixFields" }
  | { kind: "none" };

export interface TestProblem {
  /** Short, plain: what happened. */
  title: string;
  /** What to do next. */
  detail: string;
  next: NextStep;
  /** Per field, from a 422 (field "" for the request as a whole). */
  problems: { field: string; message: string }[];
}

const NOT_CONFIGURED = /The (\S+) service is not configured on this server/;
const MISSING_ARGS = /Missing required argument\(s\): (.+?)\.?$/;

/** A 422 problem "tool.path: String should match …" as a spec field and its message. */
export function problemField(text: string): { field: string; message: string } {
  const match = /^([^:]+): (.*)$/s.exec(text);
  if (!match) return { field: "", message: text };
  const [, loc, message] = match;
  const parts = loc.split(".");
  if (parts[0] === "tool") return { field: parts.slice(1).join("."), message };
  return { field: "", message: `${loc}: ${message}` };
}

/** A run that resolved but did not succeed (401, 403, 422, or ok: false). */
export function explainOutcome(outcome: TestOutcome, ctx: { mcpScopesConfigured: boolean }): TestProblem | null {
  const { status, body } = outcome;
  if (status === 403) {
    // The MCP server's own words: no GPN claim in the token, or the GPN is not in its list.
    return {
      title: body.error ?? "The MCP server does not let you run tests.",
      detail:
        "Who may test is configured on the MCP server (its catalog.admin_users), separately from who may edit the catalog in our API.",
      next: { kind: "none" },
      problems: [],
    };
  }
  if (status === 401) {
    return {
      title: "The MCP server refused your sign-in",
      detail: ctx.mcpScopesConfigured
        ? "Sign out and in again. If that does not help, this app's registration needs the delegated permission for the MCP server's scope (mcpScopes in auth.config.ts), with consent."
        : "No token was sent: mcpScopes in src/config/auth.config.ts is empty. Set it to the MCP server's scope, e.g. api://<mcp-client-id>/access_as_user.",
      next: { kind: "signIn" },
      problems: [],
    };
  }
  if (status === 422) {
    return {
      title: body.error ?? "The MCP server could not read this tool",
      detail: "Fix these fields and run again. The MCP server checks some things more strictly than the catalog API.",
      next: { kind: "fixFields" },
      problems: (body.problems ?? []).map(problemField),
    };
  }
  if (body.ok) return null;
  return explainToolError(body);
}

function explainToolError(body: TestResponse): TestProblem {
  const error = body.error ?? "The tool failed without a message.";
  const backend = NOT_CONFIGURED.exec(error);
  if (backend) {
    return {
      title: `The MCP server does not know the backend ${backend[1]}`,
      detail: `Publish the backend ${backend[1]} first (the test uses the published backend), then wait a few seconds for the MCP server to load it.`,
      next: { kind: "openBackend", backend: backend[1] },
      problems: [],
    };
  }
  const missing = MISSING_ARGS.exec(error);
  if (missing) {
    return { title: "An argument for the path is missing", detail: `Fill in ${missing[1]} in the arguments above.`, next: { kind: "none" }, problems: [] };
  }
  const status = body.trace?.status;
  let detail = "This is the message the agent would get.";
  if (status === 401 || status === 403) detail += " The backend refused the credentials: check the backend's sign-in mode and scopes, and that you may use the backend.";
  else if (status === 404) detail += " The backend found nothing: check the path and the arguments in the request below.";
  else if (status && status >= 500) detail += " The backend failed: its response is in the trace below.";
  else if (status === null || status === undefined) detail += " The backend was not reached (see the trace); quote the request id when asking for the server logs.";
  return { title: error, detail, next: { kind: "none" }, problems: [] };
}

/** A run that did not reach the MCP server or got no usable answer. */
export function explainFailure(error: unknown, ctx: { mcpServerUrl: string; origin: string }): TestProblem {
  if (error instanceof ApiError) {
    // Before a run our API turns the draft into the tool the MCP server gets; it could not.
    const fields = error.problems.length > 0;
    return {
      title: fields ? "Our API could not read this tool" : "Our API did not prepare the tool for the test",
      detail: fields ? "Fix these fields and run again. The tool did not run." : `${error.message} The tool did not run.`,
      next: { kind: fields ? "fixFields" : "none" },
      problems: error.problems,
    };
  }
  if (error instanceof McpNotConfiguredError) {
    return { title: "Testing is off", detail: "Set mcpServerUrl in src/config/api.config.ts to the MCP server's URL.", next: { kind: "none" }, problems: [] };
  }
  if (error instanceof McpUnreachableError) {
    return {
      title: `The MCP server at ${ctx.mcpServerUrl} did not answer`,
      detail: `Check that it is running at that URL (mcpServerUrl in api.config.ts), and that its server.cors_origins includes ${ctx.origin}: a browser refuses the answer otherwise.`,
      next: { kind: "none" },
      problems: [],
    };
  }
  if (error instanceof McpHttpError) return { title: `The MCP server answered ${error.status}`, detail: error.message, next: { kind: "none" }, problems: [] };
  const name = (error as { name?: unknown } | null)?.name;
  if (name === "InteractionRequiredAuthError" || name === "BrowserAuthError") {
    return {
      title: "No token for the MCP server",
      detail: "Your consent for the MCP server's scope is missing or expired. Sign out and in again; the app asks for it at sign-in.",
      next: { kind: "signIn" },
      problems: [],
    };
  }
  return { title: "The test could not run", detail: error instanceof Error ? error.message : String(error), next: { kind: "none" }, problems: [] };
}

/** The backend's answer before `select`, when the trace has it: for "Try select". */
export function selectInput(body: TestResponse, spec: Record<string, unknown>, ranWithSelect: boolean): { ok: true; data: unknown } | { ok: false; reason: string } {
  const trace = body.trace;
  if (!trace) return { ok: false, reason: "The run has no response." };
  if (trace.sse_events !== undefined) {
    const decoder = (spec.sse as { decoder?: unknown } | null)?.decoder;
    if (decoder === "array") {
      // As the MCP server's sse.array() builds it.
      return {
        ok: true,
        data: trace.sse_events.map((e) => {
          let data: unknown = e.data;
          try {
            data = JSON.parse(e.data);
          } catch {
            // Text stays text.
          }
          return { event: e.event ?? "message", data };
        }),
      };
    }
    if (!ranWithSelect && body.ok) return { ok: true, data: body.result };
    return { ok: false, reason: "For a text or typed stream, run once without select to try expressions on the full answer." };
  }
  if (trace.response_body === null || trace.response_body === undefined) return { ok: false, reason: "The backend sent no body." };
  try {
    return { ok: true, data: JSON.parse(trace.response_body) };
  } catch {
    return { ok: false, reason: "The response is not JSON, so select does not apply." };
  }
}
