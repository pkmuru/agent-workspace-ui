/*
 * Complete, valid examples a new backend, tool or app starts from: the developer edits a working
 * spec instead of filling in a blank form.
 */
import { type AppSpec, type BackendSpec, type CatalogKind, NO_CALL, type ToolSpec } from "./catalogSchema";

export interface Starter<T> {
  id: string;
  title: string;
  summary: string;
  /** Shown as the starter's one-line example. */
  example: string;
  /** backend: the backend name to use (a tool starter); the first backend in the catalog when empty. */
  build: (backend: string) => T;
}

export const TOOL_STARTERS: Starter<ToolSpec>[] = [
  {
    id: "rest-get",
    title: "REST: get one item by id",
    summary: "GET with the id in the path and an optional query flag; select picks the fields the agent needs.",
    example: "GET /orders/{order_id}?lines=true",
    build: (backend) => ({
      name: "get",
      group: "orders",
      description: "Get one order by its id. Example: order_id \"ORD-1001\".",
      use_when: "The user names an order id.",
      not_for: "Listing or searching orders.\nChanging or cancelling an order.",
      prerequisites: "",
      output: "The order's status, amount and customer.",
      sensitivity: "",
      action_type: "READ",
      annotations: { readOnlyHint: true, openWorldHint: false },
      enabled: true,
      input_schema: {
        type: "object",
        properties: {
          order_id: { type: "string", description: "The order id, e.g. ORD-1001.", examples: ["ORD-1001"] },
          include_lines: { type: "boolean", description: "Also return the order lines.", default: false },
        },
        required: ["order_id"],
      },
      backend,
      method: "GET",
      path: "/orders/{order_id}",
      mode: "rest",
      sse: null,
      query: { lines: "${args.include_lines}" },
      body: null,
      headers: {},
      select: "{id: id, status: status, amount: total.amount, customer: customer.name}",
      errors: [{ status: 404, contains: null, message: "There is no order ${args.order_id}." }],
    }),
  },
  {
    id: "rest-post",
    title: "REST: POST a JSON body",
    summary: "POST with a body built from the arguments; empty optional arguments are left out.",
    example: "POST /tickets {title, priority, tags}",
    build: (backend) => ({
      name: "create",
      group: "tickets",
      description: "Create a support ticket for the user. Example: title \"VPN drops every hour\", priority \"high\".",
      use_when: "The user asks to open or report a ticket.",
      not_for: "",
      prerequisites: "",
      output: "The new ticket's id and its link.",
      sensitivity: "",
      // It creates something other people see and act on.
      action_type: "ACT",
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
      enabled: true,
      input_schema: {
        type: "object",
        properties: {
          title: { type: "string", description: "One line: what is wrong.", examples: ["VPN drops every hour"] },
          priority: { type: "string", description: "How urgent.", enum: ["low", "normal", "high"], default: "normal" },
          tags: { type: "array", description: "Optional labels, e.g. [\"vpn\"].", items: { type: "string" } },
        },
        required: ["title"],
      },
      backend,
      method: "POST",
      path: "/tickets",
      mode: "rest",
      sse: null,
      query: {},
      body: { title: "${args.title}", priority: "${args.priority}", tags: "${args.tags}", source: "agent" },
      headers: {},
      select: "{id: id, url: links.self}",
      errors: [{ status: 400, contains: null, message: "The ticket was refused: check the title and priority." }],
    }),
  },
  {
    id: "sse-text",
    title: "SSE: stream a text answer",
    summary: "POST a question; the answer streams back as Server-Sent Events and is joined into text.",
    example: "POST /ask → data: {\"delta\": \"Hel\"} …",
    build: (backend) => ({
      name: "ask",
      group: "assistant",
      description:
        "Ask the assistant a question; the answer streams back as text. Example: question \"What is the fee for a Swiss equity trade?\".",
      use_when: "The user has an open question about our products.",
      not_for: "",
      prerequisites: "",
      output: "The answer as text.",
      sensitivity: "",
      action_type: "READ",
      annotations: { readOnlyHint: true, openWorldHint: false },
      enabled: true,
      input_schema: {
        type: "object",
        properties: {
          question: { type: "string", description: "The question, in plain words.", examples: ["What does the fee for a Swiss equity trade depend on?"] },
          language: { type: "string", description: "Answer language.", enum: ["en", "de"] },
        },
        required: ["question"],
      },
      backend,
      method: "POST",
      path: "/ask",
      mode: "sse",
      sse: { decoder: "text", text_field: "delta", progress: "text" },
      query: {},
      body: { question: "${args.question}", options: { language: "${args.language}" } },
      headers: { Accept: "text/event-stream" },
      select: null,
      errors: [{ status: 429, contains: null, message: "The assistant is busy; try again in a minute." }],
    }),
  },
];

const backendBase = (name: string, base_url: string): BackendSpec => ({
  name,
  base_url,
  auth: "none",
  scopes: [],
  api_key_ref: "",
  api_key_header: "X-Api-Key",
  headers: { Accept: "application/json" },
  timeout_seconds: 30,
  stream_idle_timeout_seconds: 120,
  stream_total_timeout_seconds: 300,
  endpoints: {},
  probe_path: "",
  enabled: true,
});

export const BACKEND_STARTERS: Starter<BackendSpec>[] = [
  {
    id: "obo",
    title: "As the user (on-behalf-of)",
    summary: "The MCP server exchanges the user's token for one for this backend. The usual choice.",
    example: "scopes: api://<backend-client-id>/access_as_user",
    build: () => ({ ...backendBase("orders", "https://orders.example.com/api"), auth: "obo", scopes: ["api://00000000-0000-0000-0000-000000000000/access_as_user"] }),
  },
  {
    id: "app",
    title: "As the MCP server (app token)",
    summary: "The MCP server signs in as itself; every user gets the same access.",
    example: "scopes: api://<backend-client-id>/.default",
    build: () => ({ ...backendBase("reports", "https://reports.example.com"), auth: "app", scopes: ["api://00000000-0000-0000-0000-000000000000/.default"] }),
  },
  {
    id: "passthrough",
    title: "The user's token as is",
    summary: "Forwards the token the agent sent; only for backends that accept the MCP server's audience.",
    example: "Authorization: Bearer <the caller's token>",
    build: () => ({ ...backendBase("gateway", "https://gateway.example.com"), auth: "passthrough" }),
  },
  {
    id: "api_key",
    title: "API key",
    summary: "A key in a header. The key is a secret on the MCP server; the catalog only names it.",
    example: "api_key_ref: briefings_api_key → X-Api-Key",
    build: () => ({ ...backendBase("briefings", "https://briefings.example.com"), auth: "api_key", api_key_ref: "briefings_api_key" }),
  },
  {
    id: "none",
    title: "No sign-in",
    summary: "Public or local services, e.g. the MCP server's mock backend on localhost.",
    example: "http://localhost:9000",
    build: () => backendBase("mock", "http://localhost:9000"),
  },
];

const appBase = (html_url: string): AppSpec => ({
  name: "hello",
  title: "Hello",
  description: "Greets the user by name.",
  html_url,
  enabled: true,
});

export const APP_STARTERS: Starter<AppSpec>[] = [
  {
    id: "page",
    title: "A deployed page",
    summary: "A page of staat-mcp-apps where it is deployed: its folder's index.html. Its host must be in the API's catalog.allowed_hosts.",
    example: "https://<apps host>/hello/index.html",
    build: () => appBase("https://mcp-apps.example.com/hello/index.html"),
  },
  {
    id: "local",
    title: "A page on your machine",
    summary: "A page served by `pnpm nx preview staat-mcp-apps` after a build, for a local MCP server.",
    example: "http://localhost:5174/hello/index.html",
    build: () => appBase("http://localhost:5174/hello/index.html"),
  },
];

/** Where a new tool that opens an app starts ("Open an app", "Add a tool that opens this app"). */
export const OPEN_APP_STARTER = "open-app";

/**
 * A tool that opens an app and calls nothing (no backend): `show_<app>`. The agent calls it when
 * the user should see the app; the app gets its arguments and fetches what it shows itself. The
 * author adds the arguments the page needs and says when to use it.
 */
export function toolOpeningApp(app: { name: string; spec: Record<string, unknown> }): ToolSpec {
  const title = typeof app.spec.title === "string" && app.spec.title.trim() ? app.spec.title.trim() : app.name;
  const about = typeof app.spec.description === "string" ? app.spec.description.trim() : "";
  return {
    name: app.name,
    group: "show",
    description: `Show the user the app "${title}" in the chat.${about ? ` ${about}` : ""}`,
    use_when: `The user wants to see ${title}.`,
    not_for: "",
    prerequisites: "",
    output: "Only that the app is shown; what it shows is not returned to you.",
    sensitivity: "",
    action_type: "READ",
    annotations: { readOnlyHint: true, openWorldHint: false },
    enabled: true,
    input_schema: { type: "object", properties: {} },
    ...NO_CALL,
    errors: [],
    app: app.name,
  };
}

/** The starters of a kind. */
export function startersFor(kind: CatalogKind): Starter<Record<string, unknown>>[] {
  return kind === "tools" ? TOOL_STARTERS : kind === "apps" ? APP_STARTERS : BACKEND_STARTERS;
}

/** A copy of a spec under a free name: `<name>_copy`, `<name>_copy2`, … */
export function copyName(name: string, taken: (candidate: string) => boolean): string {
  const base = `${name}_copy`.slice(0, 60);
  if (!taken(base)) return base;
  for (let n = 2; ; n++) if (!taken(`${base}${n}`)) return `${base}${n}`;
}
