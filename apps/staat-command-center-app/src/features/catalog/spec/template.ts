/*
 * How the MCP server fills a tool's templates and builds its request, ported from staat-mcp
 * (catalog/specs.py `render`, `render_headers`; catalog/tool.py `execute`; core/backend.py
 * `endpoint_url`, `_headers`). Keep the two in step; template.test.ts has the same cases as the
 * server's tests/test_catalog_specs.py.
 *
 *   "${args.limit}"            the whole value: replaced by the argument, keeping its type
 *   "Bearer ${args.ticket}"    inside a longer string: interpolated as text
 *   "${context.user_gpn}"      a context variable, by the same two rules: the MCP server fills it
 *                              in from the signed-in user's token; a preview shows a placeholder
 *   null or empty ("", [], {}) values are dropped, so optional arguments can be left out
 *   "{name}" in the path       filled from the argument of that name, percent-encoded
 */

export type Args = Record<string, unknown>;

/** "${args.x}" and "${context.x}": group 1 is the namespace, group 2 the name. */
const WHOLE = /^\$\{(args|context)\.([A-Za-z_][A-Za-z0-9_]*)\}$/;
const REFERENCE = /\$\{(args|context)\.([A-Za-z_][A-Za-z0-9_]*)\}/g;
/** "{name}" in a path. */
export const PLACEHOLDER = /\{([A-Za-z_][A-Za-z0-9_]*)\}/g;

function arg(args: Args, name: string): unknown {
  return Object.hasOwn(args, name) ? (args[name] ?? null) : null;
}

/** Python's json.dumps (separators ", " and ": ", non-ASCII kept). */
export function pyJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(pyJson).join(", ")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value).map(([k, v]) => `${JSON.stringify(k)}: ${pyJson(v)}`).join(", ")}}`;
  }
  return JSON.stringify(value ?? null);
}

/** Python's str() of a JSON value, as `quote(str(value))` sees a path argument. */
export function pyStr(value: unknown): string {
  if (typeof value === "string") return value;
  return pyRepr(value);
}

function pyRepr(value: unknown): string {
  if (value === null || value === undefined) return "None";
  if (value === true) return "True";
  if (value === false) return "False";
  if (typeof value === "number") return String(value);
  if (typeof value === "string") return value.includes("'") && !value.includes('"') ? `"${value}"` : `'${value.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
  if (Array.isArray(value)) return `[${value.map(pyRepr).join(", ")}]`;
  return `{${Object.entries(value as object).map(([k, v]) => `${pyRepr(k)}: ${pyRepr(v)}`).join(", ")}}`;
}

function text(value: unknown): string {
  return typeof value === "string" ? value : pyJson(value);
}

function isEmpty(value: unknown): boolean {
  if (value === null || value === undefined || value === "") return true;
  if (Array.isArray(value)) return value.length === 0;
  return typeof value === "object" && Object.keys(value).length === 0;
}

/**
 * The template with "${args.x}" replaced from `args`, "${context.x}" from `context` (the context
 * variables) and empty values dropped.
 */
export function render(template: unknown, args: Args, context: Args = {}): unknown {
  const lookup = (namespace: string, name: string) => arg(namespace === "context" ? context : args, name);
  if (typeof template === "string") {
    const whole = WHOLE.exec(template);
    if (whole) return lookup(whole[1], whole[2]);
    return template.replace(REFERENCE, (_, namespace: string, name: string) => {
      const value = lookup(namespace, name);
      return value === null ? "" : text(value);
    });
  }
  if (Array.isArray(template)) return template.map((value) => render(value, args, context)).filter((value) => !isEmpty(value));
  if (template && typeof template === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(template)) {
      const rendered = render(value, args, context);
      if (!isEmpty(rendered)) out[key] = rendered;
    }
    return out;
  }
  return template ?? null;
}

/** Header templates: rendered, then every value as text. */
export function renderHeaders(template: Record<string, unknown> | null | undefined, args: Args, context: Args = {}): Record<string, string> {
  const rendered = render(template ?? {}, args, context) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(rendered).map(([name, value]) => [name, text(value)]));
}

/**
 * Stand-ins for the context variables in a request preview: "<user_gpn>". Only the MCP server
 * knows the real values (from the signed-in user's token); "Try it" sends them.
 */
export function contextPlaceholders(names: readonly string[]): Args {
  return Object.fromEntries(names.map((name) => [name, `<${name}>`]));
}

/** Python's urllib.parse.quote(value, safe=""): only A-Z a-z 0-9 _ . - ~ stay as they are. */
export function quotePathValue(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

/** The {name}s of a path, in order. */
export function pathParams(path: string): string[] {
  return [...path.matchAll(PLACEHOLDER)].map((m) => m[1]);
}

/** httpx's text for a query value: true/false lower case, null empty. */
function queryText(value: unknown): string {
  if (value === true) return "true";
  if (value === false) return "false";
  if (value === null || value === undefined) return "";
  return typeof value === "string" ? value : typeof value === "number" ? String(value) : pyJson(value);
}

/** `a=1&tags=x&tags=y` from a rendered query (a list value repeats the name, as httpx does). */
export function queryString(query: Record<string, unknown> | null): string {
  if (!query) return "";
  const parts: string[] = [];
  for (const [name, value] of Object.entries(query)) {
    for (const item of Array.isArray(value) ? value : [value]) parts.push(`${quotePathValue(name)}=${quotePathValue(queryText(item))}`);
  }
  return parts.join("&");
}

/** The fields of a tool spec this module reads. */
export interface RequestSpec {
  method?: unknown;
  path?: unknown;
  query?: unknown;
  body?: unknown;
  headers?: unknown;
}

export interface BackendInfo {
  base_url?: unknown;
  auth?: unknown;
  scopes?: unknown;
  headers?: unknown;
  api_key_header?: unknown;
}

export interface PreviewHeader {
  name: string;
  value: string;
  /** Where it comes from: the backend's fixed headers, the tool's template, the backend's auth, or the HTTP client. */
  from: "backend" | "tool" | "auth" | "client";
}

export interface RequestPreview {
  method: string;
  /** Absolute when the backend is known, else the path alone. */
  url: string;
  /** Path arguments the call cannot be made without (the MCP server refuses: "Missing required argument(s)"). */
  missing: string[];
  /** The rendered query (null: none). */
  query: Record<string, unknown> | null;
  /** The rendered JSON body; undefined: no body is sent. */
  body: unknown;
  headers: PreviewHeader[];
}

function authHeader(backend: BackendInfo): PreviewHeader | null {
  const scopes = Array.isArray(backend.scopes) ? backend.scopes.join(" ") : "";
  switch (backend.auth) {
    case "obo":
      return { name: "Authorization", value: `Bearer <your token, exchanged on-behalf-of for ${scopes || "(no scopes)"}>`, from: "auth" };
    case "app":
      return { name: "Authorization", value: `Bearer <the MCP server's own token for ${scopes || "(no scopes)"}>`, from: "auth" };
    case "passthrough":
      return { name: "Authorization", value: "Bearer <your token for the MCP server, as is>", from: "auth" };
    case "api_key":
      return { name: typeof backend.api_key_header === "string" && backend.api_key_header ? backend.api_key_header : "X-Api-Key", value: "<the MCP server's secret>", from: "auth" };
    default:
      return null;
  }
}

/** What the MCP server would send for these arguments (tool.py `execute`); `context` fills "${context.x}". */
export function buildRequest(spec: RequestSpec, backend: BackendInfo | undefined, args: Args, context: Args = {}): RequestPreview {
  const method = typeof spec.method === "string" ? spec.method : "GET";
  const path = typeof spec.path === "string" ? spec.path : "";
  const params = pathParams(path);
  const missing = params.filter((name) => arg(args, name) === null || args[name] === "");
  const filled = path.replace(PLACEHOLDER, (whole, name: string) =>
    missing.includes(name) ? whole : quotePathValue(pyStr(args[name])),
  );
  const base = typeof backend?.base_url === "string" ? backend.base_url.replace(/\/+$/, "") : "";
  const rendered = render(spec.query ?? {}, args, context) as Record<string, unknown>;
  const query = Object.keys(rendered).length > 0 ? rendered : null;
  const qs = queryString(query);
  const url = `${base ? `${base}/${filled.replace(/^\/+/, "")}` : filled}${qs ? `?${qs}` : ""}`;
  const bodyValue = render(spec.body ?? null, args, context);

  const headers: PreviewHeader[] = [];
  const set = (header: PreviewHeader) => {
    const at = headers.findIndex((h) => h.name.toLowerCase() === header.name.toLowerCase());
    if (at >= 0) headers.splice(at, 1);
    headers.push(header);
  };
  if (backend?.headers && typeof backend.headers === "object") {
    for (const [name, value] of Object.entries(backend.headers)) set({ name, value: String(value), from: "backend" });
  }
  const toolHeaders = spec.headers && typeof spec.headers === "object" ? (spec.headers as Record<string, unknown>) : {};
  for (const [name, value] of Object.entries(renderHeaders(toolHeaders, args, context))) set({ name, value, from: "tool" });
  const auth = backend ? authHeader(backend) : null;
  if (auth) set(auth);
  if (bodyValue !== null && !headers.some((h) => h.name.toLowerCase() === "content-type")) {
    headers.push({ name: "Content-Type", value: "application/json", from: "client" });
  }

  return { method, url, missing, query, body: bodyValue === null ? undefined : bodyValue, headers };
}
