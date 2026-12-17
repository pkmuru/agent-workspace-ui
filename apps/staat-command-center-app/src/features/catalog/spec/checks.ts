/*
 * Checks run in the browser as the user types, before any server call. They name the field
 * (a dotted path in the spec, see fields.ts) so the list can jump there.
 *
 * error:   publishing will be refused, or the MCP server would refuse or skip the tool
 * warning: allowed, but probably a mistake
 *
 * The server's own checks on publish (app/api/routes/catalog.py) stay authoritative; these are
 * the same rules where they can be checked here, plus what the MCP server (staat-mcp
 * catalog/specs.py) is stricter about than the API. What only the API can say (how long the
 * description is that the agent reads, the classification) comes from POST
 * /api/catalog/tools/check while the user types: see withApiProblems.
 */
import { APP_DESCRIPTION_MAX, APP_DISPLAYS, APP_TITLE_MAX, APP_TOOLS_MAX, CALL_FIELDS, CATALOG_NAME, DESCRIPTION_MAX, NO_CALL, SPEC_JSON_MAX, TOOL_NAME_MAX, TOOL_SECTION_MAX, TOOL_TEXT_SECTIONS, callFieldFilled, opensAppOnly, type CatalogEntry, type PublishedCatalog, type ToolTextSection } from "./catalogSchema";
import { httpUrl } from "./appResource";
import { compileJmesPath } from "./jmespath";
import { notServedReason } from "./served";
import { pathParams } from "./template";

export interface Check {
  /** Stable for React keys. */
  id: string;
  level: "error" | "warning";
  field: string;
  message: string;
  /** A one-click correction. */
  fix?: { label: string; apply: (spec: Record<string, unknown>) => Record<string, unknown> };
}

/** A JSON text field the user is typing in that does not parse (it does not reach the spec). */
export interface JsonError {
  field: string;
  message: string;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

/** MCP tool annotations the MCP server accepts (mcp ToolAnnotations; it refuses other keys). */
export const ANNOTATION_KEYS = ["title", "readOnlyHint", "destructiveHint", "idempotentHint", "openWorldHint"] as const;

/** The sections of a tool's description, as the editor names them. */
export const SECTION_TEXT_LABELS: Record<ToolTextSection, string> = { use_when: "Use when", not_for: "Not for", prerequisites: "Prerequisites", output: "Returns" };
/** 4000 -> "4,000". */
const withCommas = (n: number) => n.toLocaleString("en");

const REFERENCE = /\$\{args\.([^}]*)\}/g;
const CONTEXT_REFERENCE = /\$\{context\.([^}]*)\}/g;
const PLAIN_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** Every "${args.…}" reference (or, with CONTEXT_REFERENCE, "${context.…}") in the strings of a template, with where it is. */
function references(template: unknown, field: string, out: { name: string; field: string }[] = [], pattern = REFERENCE) {
  if (typeof template === "string") for (const m of template.matchAll(pattern)) out.push({ name: m[1], field });
  else if (Array.isArray(template)) template.forEach((value, i) => references(value, `${field}.${i}`, out, pattern));
  else if (isObject(template)) for (const [key, value] of Object.entries(template)) references(value, `${field}.${key}`, out, pattern);
  return out;
}

function nameChecks(spec: Record<string, unknown>, key: string, label: string, add: (c: Omit<Check, "id">) => void) {
  const value = spec[key];
  if (typeof value !== "string" || value === "") add({ level: "error", field: key, message: `${label} is empty.` });
  else if (!CATALOG_NAME.test(value)) add({ level: "error", field: key, message: `${label} "${value}": use lowercase letters, digits and _, starting with a letter.` });
}

function collector() {
  const checks: Check[] = [];
  const add = (check: Omit<Check, "id">) => checks.push({ ...check, id: `${check.field}:${check.message}` });
  return { checks, add };
}

export interface ToolCheckContext {
  /** The catalog's backends, to say whether the tool's backend exists and is published. */
  backends?: readonly CatalogEntry[];
  /** The App catalog, to say whether the tool's app exists and is published. */
  apps?: readonly CatalogEntry[];
  /** The catalog's tools and what the MCP server gets, to say whether a tool "Not for" names is served. */
  tools?: readonly CatalogEntry[];
  published?: PublishedCatalog;
  jsonErrors?: readonly JsonError[];
  /** The context variables "${context.<name>}" may name (GET /api/catalog/options); unchecked while unknown. */
  contextVariables?: readonly { name: string }[];
}

/** Why agents don't get a catalog tool (served.ts), or null when they do or it can't be told yet. */
function whyNotServed(tool: CatalogEntry, ctx: ToolCheckContext): string | null {
  if (!tool.published) return `${tool.name} is not published.`;
  if (!ctx.tools || !ctx.backends || !ctx.published) return null;
  return notServedReason("tools", tool.name, { tools: ctx.tools, backends: ctx.backends, apps: ctx.apps, published: ctx.published })?.message ?? null;
}

/**
 * The sections of the description: the length of each. "Not for" and "Prerequisites" send the
 * agent to other tools, so the catalog tools they name (whole words) must be ones agents get;
 * "Not for" naming the tool itself is a mistake.
 */
function sectionChecks(spec: Record<string, unknown>, toolName: string, ctx: ToolCheckContext, add: (c: Omit<Check, "id">) => void) {
  for (const field of TOOL_TEXT_SECTIONS) {
    const label = `"${SECTION_TEXT_LABELS[field]}"`;
    const text = typeof spec[field] === "string" ? spec[field] : "";
    if (text.length > TOOL_SECTION_MAX) add({ level: "error", field, message: `${label} has ${withCommas(text.length)} characters: at most ${withCommas(TOOL_SECTION_MAX)}.` });
    if (field !== "not_for" && field !== "prerequisites") continue;
    const words = new Set(text.match(/[A-Za-z0-9_]+/g));
    if (field === "not_for" && words.has(toolName)) add({ level: "warning", field, message: '"Not for" names this tool itself: name the tool to use instead.' });
    for (const tool of ctx.tools ?? []) {
      if (tool.name === toolName || !words.has(tool.name)) continue;
      const reason = whyNotServed(tool, ctx);
      if (reason) add({ level: "warning", field, message: `${label} names ${tool.name}, which agents don't get. ${reason}` });
    }
  }
}

/**
 * The list with what the API says publishing would refuse (POST /api/catalog/tools/check) added.
 * Left out: a problem the API already reported for the last save or publish (`reported`), and one
 * for a field that has an error here already, which says the same sooner and may offer a fix.
 */
export function withApiProblems(checks: Check[], api: readonly { field: string; message: string }[], reported: readonly { field: string; message: string }[] = []): Check[] {
  const top = (field: string) => field.split(".")[0];
  const taken = new Set(checks.filter((c) => c.level === "error").map((c) => top(c.field)));
  const extra = api
    .filter((p) => !taken.has(top(p.field)) && !reported.some((r) => r.field === p.field && r.message === p.message))
    .map((p): Check => ({ id: `api:${p.field}:${p.message}`, level: "error", field: p.field, message: p.message }));
  return extra.length > 0 ? [...checks, ...extra] : checks;
}

export function toolChecks(spec: Record<string, unknown>, ctx: ToolCheckContext = {}): Check[] {
  const { checks, add } = collector();
  for (const error of ctx.jsonErrors ?? []) add({ level: "error", field: error.field, message: `Invalid JSON: ${error.message}` });

  // Basics
  nameChecks(spec, "group", "Group", add);
  nameChecks(spec, "name", "Name", add);
  const toolName = `${spec.group ?? ""}_${spec.name ?? ""}`;
  if (toolName.length > TOOL_NAME_MAX) add({ level: "error", field: "name", message: `The tool name ${toolName} is longer than ${TOOL_NAME_MAX} characters.` });
  if (typeof spec.description !== "string" || !spec.description.trim()) add({ level: "error", field: "description", message: "Description is empty: the agent decides from it when to use the tool." });
  else if (spec.description.trim().length < 40) add({ level: "warning", field: "description", message: "Description is very short: say what the tool does and give an example call." });
  else if (spec.description.length > DESCRIPTION_MAX) add({ level: "error", field: "description", message: `Description has ${withCommas(spec.description.length)} characters: at most ${withCommas(DESCRIPTION_MAX)}.` });
  sectionChecks(spec, toolName, ctx, add);

  const appOnly = opensAppOnly(spec);
  if (appOnly) {
    // It calls nothing: its arguments go to its app, which fetches what it shows.
  } else if (typeof spec.backend !== "string" || !spec.backend) add({ level: "error", field: "backend", message: "No backend chosen." });
  else if (ctx.backends) {
    const backend = ctx.backends.find((b) => b.name === spec.backend);
    if (!backend) add({ level: "error", field: "backend", message: `The backend ${spec.backend} does not exist.` });
    else if (!backend.published) add({ level: "warning", field: "backend", message: `The backend ${spec.backend} is not published: the tool can be neither tested nor published.` });
  }

  if (isObject(spec.annotations)) {
    for (const key of Object.keys(spec.annotations)) {
      if (!(ANNOTATION_KEYS as readonly string[]).includes(key)) {
        add({
          level: "error", field: "annotations", message: `Annotation "${key}" is unknown: the MCP server only accepts ${ANNOTATION_KEYS.join(", ")}.`,
          fix: { label: `Remove ${key}`, apply: (s) => ({ ...s, annotations: Object.fromEntries(Object.entries(s.annotations as object).filter(([k]) => k !== key)) }) },
        });
      }
    }
  }

  // Arguments
  const schema = spec.input_schema;
  const properties = isObject(schema) && isObject(schema.properties) ? schema.properties : {};
  const defined = new Set(Object.keys(properties));
  if (!isObject(schema) || schema.type !== "object") add({ level: "error", field: "input_schema", message: 'The argument schema needs "type": "object".' });
  if (isObject(schema) && Array.isArray(schema.required)) {
    for (const name of schema.required) {
      if (typeof name === "string" && !defined.has(name)) add({ level: "error", field: "input_schema", message: `"${name}" is required but not defined.` });
    }
  }

  if (appOnly) appOnlyChecks(spec, add);
  else callChecks(spec, ctx, add);

  if (typeof spec.app === "string" && spec.app && ctx.apps) {
    const app = ctx.apps.find((a) => a.name === spec.app);
    if (!app) add({ level: "error", field: "app", message: `The app ${spec.app} does not exist.` });
    else if (!app.published) add({ level: "warning", field: "app", message: `The app ${spec.app} is not published: the tool cannot be published.` });
  }

  if (JSON.stringify(spec).length > SPEC_JSON_MAX) add({ level: "error", field: "", message: "This tool is too large to save. Shorten the argument schema or the templates." });
  return checks;
}

/**
 * A tool without a backend: it needs the app it opens, and none of the call's fields, which the
 * MCP server would refuse (the editor's "None" backend clears them; JSON may not).
 */
function appOnlyChecks(spec: Record<string, unknown>, add: (c: Omit<Check, "id">) => void) {
  if (typeof spec.app !== "string" || !spec.app) {
    add({ level: "error", field: "app", message: "A tool without a backend opens an app: choose it under App." });
  }
  for (const field of CALL_FIELDS) {
    if (!callFieldFilled(spec, field)) continue;
    add({
      level: "error", field, message: `${field} is only for a tool with a backend: this one makes no call.`,
      fix: { label: `Remove ${field}`, apply: (s) => ({ ...s, [field]: NO_CALL[field] }) },
    });
  }
}

/** The call to the backend and what is done with its answer. */
function callChecks(spec: Record<string, unknown>, ctx: ToolCheckContext, add: (c: Omit<Check, "id">) => void) {
  const schema = spec.input_schema;
  const properties = isObject(schema) && isObject(schema.properties) ? schema.properties : {};
  const defined = new Set(Object.keys(properties));
  if (typeof spec.method !== "string" || !spec.method) add({ level: "error", field: "method", message: "Choose the HTTP method." });

  // Call
  const path = typeof spec.path === "string" ? spec.path : "";
  if (!path.startsWith("/")) {
    add({
      level: "error", field: "path", message: 'The path must start with "/" (it is relative to the backend\'s base URL).',
      fix: { label: "Add /", apply: (s) => ({ ...s, path: `/${String(s.path ?? "")}` }) },
    });
  }
  const braces = path.replace(/\{[A-Za-z_][A-Za-z0-9_]*\}/g, "");
  if (braces.includes("{") || braces.includes("}")) add({ level: "error", field: "path", message: "Path placeholders are {name}, a plain argument name." });

  const used: { name: string; field: string }[] = pathParams(path).map((name) => ({ name, field: "path" }));
  for (const field of ["query", "body", "headers"]) used.push(...references(spec[field], field));
  if (Array.isArray(spec.errors)) spec.errors.forEach((rule, i) => isObject(rule) && used.push(...references(rule.message, `errors.${i}.message`)));

  const reported = new Set<string>();
  for (const { name, field } of used) {
    const top = field.split(".").slice(0, field.startsWith("errors") ? 3 : 1).join(".");
    if (!PLAIN_NAME.test(name)) {
      const [first] = name.split(".");
      if (name.includes(".") && PLAIN_NAME.test(first)) {
        add({ level: "error", field: top, message: `\${args.${name}} is not supported: only whole arguments, e.g. \${args.${first}}. The MCP server would send it as literal text.` });
      } else add({ level: "error", field: top, message: `\${args.${name}} is not a valid reference: use \${args.<argument name>}.` });
      continue;
    }
    if (!defined.has(name) && !reported.has(`${top}:${name}`)) {
      reported.add(`${top}:${name}`);
      add({ level: "error", field: top, message: top === "path" ? `{${name}} is not an argument: define it under Arguments.` : `\${args.${name}} is not an argument: define it under Arguments.` });
    }
  }
  const usedNames = new Set(used.map((u) => u.name));
  for (const name of defined) {
    if (!usedNames.has(name)) add({ level: "warning", field: "input_schema", message: `The argument "${name}" is never used in the path, query, body or headers.` });
  }

  // Context variables: filled in by the MCP server from the user's token; publishing refuses other names.
  if (ctx.contextVariables) {
    const known = ctx.contextVariables.map((variable) => variable.name);
    const usedContext: { name: string; field: string }[] = [];
    for (const field of ["query", "body", "headers"]) references(spec[field], field, usedContext, CONTEXT_REFERENCE);
    if (Array.isArray(spec.errors)) spec.errors.forEach((rule, i) => isObject(rule) && references(rule.message, `errors.${i}.message`, usedContext, CONTEXT_REFERENCE));
    const reportedContext = new Set<string>();
    for (const { name, field } of usedContext) {
      const top = field.split(".").slice(0, field.startsWith("errors") ? 3 : 1).join(".");
      if (known.includes(name) || reportedContext.has(`${top}:${name}`)) continue;
      reportedContext.add(`${top}:${name}`);
      add({ level: "error", field: top, message: `\${context.${name}} is not a context variable. Known: ${known.join(", ") || "none"}.` });
    }
  }

  if (spec.mode === "rest" && spec.sse !== null && spec.sse !== undefined) {
    add({ level: "error", field: "sse", message: "SSE options are set but mode is rest.", fix: { label: "Remove SSE options", apply: (s) => ({ ...s, sse: null }) } });
  }
  if (spec.method === "GET" && spec.body !== null && spec.body !== undefined) add({ level: "warning", field: "body", message: "A GET request with a body: most backends ignore or refuse it." });
  for (const field of ["query", "headers"]) {
    if (spec[field] !== undefined && spec[field] !== null && !isObject(spec[field])) add({ level: "error", field, message: `${field} must be a JSON object, or empty for none.` });
  }
  if (isObject(spec.headers)) {
    for (const [name, value] of Object.entries(spec.headers)) {
      if (typeof value !== "string") add({ level: "error", field: "headers", message: `The header ${name} must be text, e.g. "\${args.x}" in quotes.` });
    }
  }

  // Response
  if (typeof spec.select === "string") {
    if (!spec.select.trim()) add({ level: "error", field: "select", message: "select is empty: remove it to return the response as is.", fix: { label: "Remove select", apply: (s) => ({ ...s, select: null }) } });
    else {
      const problem = compileJmesPath(spec.select);
      if (problem) add({ level: "error", field: "select", message: `Not a valid JMESPath expression: ${problem}` });
    }
  }
  if (Array.isArray(spec.errors)) {
    spec.errors.forEach((rule, i) => {
      if (!isObject(rule)) return;
      const status = rule.status;
      if (typeof status !== "number" || !Number.isInteger(status) || status < 100 || status > 599) add({ level: "error", field: `errors.${i}.status`, message: "Status must be a number from 300 to 599." });
      else if (status < 300) add({ level: "error", field: `errors.${i}.status`, message: `Status ${status} is not an error: the MCP server only accepts 300 to 599.` });
      if (typeof rule.message !== "string" || !rule.message.trim()) add({ level: "error", field: `errors.${i}.message`, message: "The message for the agent is empty." });
    });
  }
}

export interface BackendCheckContext {
  jsonErrors?: readonly JsonError[];
}

const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

export interface AppCheckContext extends BackendCheckContext {
  /** The Tool catalog, to say whether the tools the page may call exist and are published. */
  tools?: readonly CatalogEntry[];
}

/** An app of the App catalog: a page the MCP server fetches from html_url, and the tools it may call. */
export function appChecks(spec: Record<string, unknown>, ctx: AppCheckContext = {}): Check[] {
  const { checks, add } = collector();
  for (const error of ctx.jsonErrors ?? []) add({ level: "error", field: error.field, message: `Invalid JSON: ${error.message}` });
  nameChecks(spec, "name", "Name", add);

  const title = typeof spec.title === "string" ? spec.title.trim() : "";
  if (!title) add({ level: "error", field: "title", message: "Title is empty: hosts show it as the app's name." });
  else if (title.length > APP_TITLE_MAX) add({ level: "error", field: "title", message: `Title has ${title.length} characters: at most ${APP_TITLE_MAX}.` });
  const description = typeof spec.description === "string" ? spec.description : "";
  if (description.length > APP_DESCRIPTION_MAX) add({ level: "error", field: "description", message: `Description has ${withCommas(description.length)} characters: at most ${withCommas(APP_DESCRIPTION_MAX)}.` });

  const raw = typeof spec.html_url === "string" ? spec.html_url.trim() : "";
  const url = httpUrl(raw);
  if (!raw) add({ level: "error", field: "html_url", message: "Page URL is empty." });
  else if (!url) add({ level: "error", field: "html_url", message: "Page URL must be an absolute http(s) URL, e.g. https://mcp-apps.example.com/hello/index.html." });
  else if (url.protocol === "http:" && !LOCAL_HOSTS.includes(url.hostname)) {
    add({ level: "warning", field: "html_url", message: "The page is served over http: fine on your machine, but a host served over https blocks its scripts." });
  }
  if (spec.display !== undefined && !(APP_DISPLAYS as readonly unknown[]).includes(spec.display)) {
    add({ level: "error", field: "display", message: `Shown must be ${APP_DISPLAYS.join(" or ")}.` });
  }

  if (spec.tools !== undefined && !Array.isArray(spec.tools)) add({ level: "error", field: "tools", message: "Tools the page may call must be a list of tool names." });
  const tools = Array.isArray(spec.tools) ? spec.tools : [];
  if (tools.length > APP_TOOLS_MAX) add({ level: "error", field: "tools", message: `The page may call at most ${APP_TOOLS_MAX} tools; it lists ${tools.length}.` });
  for (const tool of tools) {
    if (typeof tool !== "string" || !CATALOG_NAME.test(tool)) { add({ level: "error", field: "tools", message: `${JSON.stringify(tool)} is not a tool name.` }); continue; }
    const entry = ctx.tools?.find((t) => t.name === tool);
    if (ctx.tools && !entry) add({ level: "error", field: "tools", message: `The tool ${tool} does not exist.` });
    else if (entry && !entry.published) add({ level: "warning", field: "tools", message: `The tool ${tool} is not published: the app cannot be published.` });
    else if (entry && (entry.published ?? entry.draft).app === spec.name) {
      add({
        level: "warning", field: "tools", message: `${tool} opens this app, so the page may call it anyway. Listed here, each needs the other published first.`,
        fix: { label: `Remove ${tool}`, apply: (s) => {
          const rest = (Array.isArray(s.tools) ? s.tools : []).filter((t) => t !== tool);
          return { ...s, tools: rest.length ? rest : undefined };
        } },
      });
    }
  }
  return checks;
}

/**
 * A value that looks like a key or token rather than the name of one. Secret names are
 * snake_case in one case (orders_api_key, ORDERS_API_KEY); keys mix case and digits.
 */
export function looksLikeSecret(value: string): boolean {
  if (/^[a-z][a-z0-9_]*$/.test(value) || /^[A-Z][A-Z0-9_]*$/.test(value)) return false;
  if (/^ey[A-Za-z0-9_-]{10,}\./.test(value)) return true; // a JWT
  const digits = value.replace(/\D/g, "").length;
  return value.length >= 16 && /[a-z]/.test(value) && /[A-Z]/.test(value) && digits >= 2;
}

export function backendChecks(spec: Record<string, unknown>, ctx: BackendCheckContext = {}): Check[] {
  const { checks, add } = collector();
  for (const error of ctx.jsonErrors ?? []) add({ level: "error", field: error.field, message: `Invalid JSON: ${error.message}` });
  nameChecks(spec, "name", "Name", add);

  const url = typeof spec.base_url === "string" ? spec.base_url.trim() : "";
  let parsed: URL | null = null;
  try {
    parsed = new URL(url);
  } catch {
    parsed = null;
  }
  if (!url) add({ level: "error", field: "base_url", message: "Base URL is empty." });
  else if (!parsed || !["http:", "https:"].includes(parsed.protocol) || !parsed.hostname) add({ level: "error", field: "base_url", message: "Base URL must be an absolute http(s) URL, e.g. https://orders.example.com/api." });
  else if (parsed.search || parsed.hash) add({ level: "warning", field: "base_url", message: "Base URL has a query or fragment; tools add their path after it." });

  const auth = spec.auth;
  const scopes = Array.isArray(spec.scopes) ? spec.scopes.filter((s) => typeof s === "string" && s.trim()) : [];
  if ((auth === "obo" || auth === "app") && scopes.length === 0) {
    add({ level: "error", field: "scopes", message: `Sign-in ${auth} needs at least one scope, e.g. ${auth === "app" ? "api://<backend-client-id>/.default" : "api://<backend-client-id>/access_as_user"}.` });
  }
  if (auth === "app" && scopes.some((s) => typeof s === "string" && !s.endsWith("/.default"))) {
    add({ level: "warning", field: "scopes", message: 'An app token (client credentials) needs a "<resource>/.default" scope.' });
  }
  const ref = typeof spec.api_key_ref === "string" ? spec.api_key_ref : "";
  if (auth === "api_key" && !ref.trim()) add({ level: "error", field: "api_key_ref", message: "Sign-in api_key needs the NAME of the secret configured on the MCP server." });
  if (ref && looksLikeSecret(ref)) add({ level: "error", field: "api_key_ref", message: "This looks like a key itself. Enter the NAME of the MCP server's secret (e.g. orders_api_key), never the key." });
  if (ref && auth !== "api_key") add({ level: "warning", field: "api_key_ref", message: `A secret name is set but sign-in is ${String(auth)}; it is not used.` });

  for (const key of ["timeout_seconds", "stream_idle_timeout_seconds", "stream_total_timeout_seconds"]) {
    const value = spec[key];
    if (value !== undefined && (typeof value !== "number" || !(value > 0))) add({ level: "error", field: key, message: "Must be a number of seconds above 0." });
  }
  for (const key of ["headers", "endpoints"]) {
    const value = spec[key];
    if (value === undefined) continue;
    if (!isObject(value)) add({ level: "error", field: key, message: `${key} must be a JSON object.` });
    else for (const [name, v] of Object.entries(value)) if (typeof v !== "string") add({ level: "error", field: key, message: `${key}.${name} must be text.` });
  }
  if (isObject(spec.headers) && Object.keys(spec.headers).some((h) => ["authorization", "x-api-key"].includes(h.toLowerCase()))) {
    add({ level: "error", field: "headers", message: "Do not put credentials in headers: choose a sign-in mode instead (they would be stored in the catalog)." });
  }
  const probe = typeof spec.probe_path === "string" ? spec.probe_path : "";
  if (probe && !probe.startsWith("/")) add({ level: "error", field: "probe_path", message: 'The probe path must start with "/".' });
  return checks;
}
