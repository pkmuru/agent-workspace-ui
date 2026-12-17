import { describe, expect, it } from "vitest";
import type { CatalogEntry } from "./catalogSchema";
import { AppSpecSchema, ToolSpecSchema, BackendSpecSchema } from "./catalogSchema";
import { appChecks, backendChecks, toolChecks, withApiProblems } from "./checks";
import { APP_STARTERS, BACKEND_STARTERS, TOOL_STARTERS, copyName, toolOpeningApp } from "./starters";

const entry = (name: string, published: boolean): CatalogEntry => ({
  name,
  draft: { name },
  published: published ? { name } : null,
  state: published ? "published" : "draft",
  updatedBy: "u",
  updatedByName: "",
  updatedAt: "2026-11-27T10:00:00Z",
  publishedBy: null,
  publishedByName: null,
  publishedAt: null,
  agentDescription: null,
});

const tool = (fields: Record<string, unknown> = {}) => ({ ...TOOL_STARTERS[0].build("orders"), ...fields });
const messages = (checks: { field: string; message: string }[]) => checks.map((c) => `${c.field}: ${c.message}`);

describe("starters", () => {
  it("are complete, valid specs without a single check", () => {
    for (const starter of TOOL_STARTERS) {
      const spec = starter.build("orders");
      expect(ToolSpecSchema.parse(spec)).toEqual(spec);
      expect(messages(toolChecks(spec, { backends: [entry("orders", true)] }))).toEqual([]);
    }
    for (const starter of BACKEND_STARTERS) {
      const spec = starter.build("");
      expect(BackendSpecSchema.parse(spec)).toEqual(spec);
      expect(messages(backendChecks(spec))).toEqual([]);
    }
    for (const starter of APP_STARTERS) {
      const spec = starter.build("");
      expect(AppSpecSchema.parse(spec)).toEqual(spec);
      expect(messages(appChecks(spec))).toEqual([]);
    }
  });

  it("names copies after a free name", () => {
    const taken = new Set(["get_copy", "get_copy2"]);
    expect(copyName("get", (n) => taken.has(n))).toBe("get_copy3");
    expect(copyName("list", () => false)).toBe("list_copy");
  });
});

describe("tool checks", () => {
  it("finds arguments used but not defined, in the path and in every template", () => {
    const checks = toolChecks(tool({
      path: "/orders/{order_id}/{line}",
      query: { q: "${args.search}" },
      body: { a: ["${args.missing_in_list}"] },
      headers: { "X-T": "Bearer ${args.ticket}" },
      errors: [{ status: 404, contains: null, message: "No ${args.nope}" }],
    }));
    expect(messages(checks)).toEqual(expect.arrayContaining([
      "path: {line} is not an argument: define it under Arguments.",
      "query: ${args.search} is not an argument: define it under Arguments.",
      "body: ${args.missing_in_list} is not an argument: define it under Arguments.",
      "headers: ${args.ticket} is not an argument: define it under Arguments.",
      "errors.0.message: ${args.nope} is not an argument: define it under Arguments.",
    ]));
    expect(checks.find((c) => c.field === "path")?.level).toBe("error");
  });

  it("warns about arguments defined but never used", () => {
    const checks = toolChecks(tool({ query: {} }));
    expect(checks).toEqual([expect.objectContaining({ level: "warning", field: "input_schema", message: expect.stringContaining('"include_lines" is never used') })]);
  });

  it("reports invalid JSON per field", () => {
    const checks = toolChecks(tool(), { jsonErrors: [{ field: "body", message: "Unexpected token } at 12" }] });
    expect(messages(checks)).toContain("body: Invalid JSON: Unexpected token } at 12");
  });

  it("wants a path starting with / and offers the fix", () => {
    const [check] = toolChecks(tool({ path: "orders/{order_id}" }));
    expect(check).toMatchObject({ level: "error", field: "path" });
    expect(check.fix?.apply({ path: "orders/{order_id}" })).toEqual({ path: "/orders/{order_id}" });
  });

  it("refuses ${args.x.y}", () => {
    const checks = toolChecks(tool({ query: { lines: "${args.include_lines}", c: "${args.order_id.customer}" } }));
    expect(messages(checks)).toEqual(["query: ${args.order_id.customer} is not supported: only whole arguments, e.g. ${args.order_id}. The MCP server would send it as literal text."]);
  });

  it("refuses SSE options with mode rest, and offers to remove them", () => {
    const [check] = toolChecks(tool({ sse: { decoder: "text", text_field: null, progress: "text" } }));
    expect(check).toMatchObject({ level: "error", field: "sse" });
    expect(check.fix?.apply({ sse: {} })).toEqual({ sse: null });
  });

  it("knows what the MCP server is stricter about than the API", () => {
    const checks = toolChecks(tool({ query: null, headers: null, annotations: { readOnly: true }, errors: [{ status: 200, contains: null, message: "x" }] }));
    expect(checks.some((c) => c.field === "query" || c.field === "headers")).toBe(false); // null is "none" on both sides
    expect(messages(checks)).toEqual(expect.arrayContaining([
      expect.stringMatching(/^annotations: Annotation "readOnly" is unknown/),
      "errors.0.status: Status 200 is not an error: the MCP server only accepts 300 to 599.",
    ]));
  });

  it("checks the backend against the catalog", () => {
    expect(messages(toolChecks(tool(), { backends: [entry("orders", false)] }))).toEqual([
      "backend: The backend orders is not published: the tool can be neither tested nor published.",
    ]);
    expect(messages(toolChecks(tool(), { backends: [] }))).toEqual(["backend: The backend orders does not exist."]);
  });

  it("checks its app against the App catalog, when it names one", () => {
    expect(messages(toolChecks(tool({ app: "hello" }), { apps: [entry("hello", true)] }))).toEqual([]);
    expect(messages(toolChecks(tool({ app: "hello" }), { apps: [entry("hello", false)] }))).toEqual([
      "app: The app hello is not published: the tool cannot be published.",
    ]);
    expect(messages(toolChecks(tool({ app: "hello" }), { apps: [] }))).toEqual(["app: The app hello does not exist."]);
    expect(messages(toolChecks(tool(), { apps: [] }))).toEqual([]);
  });

  it("checks names, description, schema and select", () => {
    const checks = toolChecks(tool({ name: "Get", description: "", input_schema: { type: "string" }, select: "items[?" }));
    expect(checks.map((c) => c.field)).toEqual(expect.arrayContaining(["name", "description", "input_schema", "select"]));
  });
});

describe("tool checks: a tool without a backend", () => {
  const appTool = (fields: Record<string, unknown> = {}) => ({ ...toolOpeningApp({ name: "contacts", spec: { title: "Contacts" } }), ...fields });

  it("starts complete and valid from an app", () => {
    const spec = appTool();
    expect(ToolSpecSchema.parse(spec)).toEqual(spec);
    expect(spec).toMatchObject({ group: "show", name: "contacts", app: "contacts", action_type: "READ" });
    expect("backend" in JSON.parse(JSON.stringify(spec))).toBe(false);
    expect(messages(toolChecks(spec, { apps: [entry("contacts", true)] }))).toEqual([]);
  });

  it("needs the app it opens", () => {
    expect(messages(toolChecks(appTool({ app: undefined })))).toEqual(["app: A tool without a backend opens an app: choose it under App."]);
    expect(messages(toolChecks(appTool(), { apps: [entry("contacts", false)] }))).toEqual(["app: The app contacts is not published: the tool cannot be published."]);
  });

  it("refuses the fields of a call, and offers to remove each", () => {
    const checks = toolChecks(appTool({ method: "GET", path: "/x", query: { a: 1 }, headers: {}, select: "id", errors: [{ status: 404, message: "x" }], mode: "sse" }));
    expect(checks.map((c) => c.field)).toEqual(["method", "path", "query", "select", "errors", "mode"]);
    const fixed = checks.reduce((spec, check) => check.fix!.apply(spec), appTool({ method: "GET", path: "/x", query: { a: 1 }, select: "id", errors: [{ status: 404, message: "x" }], mode: "sse" }) as Record<string, unknown>);
    expect(messages(toolChecks(fixed))).toEqual([]);
  });

  it("does not ask for a path, nor for its arguments to be used in one", () => {
    const spec = appTool({ input_schema: { type: "object", properties: { email: { type: "string" } }, required: ["email"] } });
    expect(messages(toolChecks(spec))).toEqual([]);
  });

  it("describes the app it opens for the agent", () => {
    expect(toolOpeningApp({ name: "hello", spec: { title: "Hello", description: "Greets someone." } }).description).toBe('Show the user the app "Hello" in the chat. Greets someone.');
  });
});

describe("tool checks: Not for and sizes", () => {
  const published = (name: string, enabled = true): CatalogEntry => ({ ...entry(name, true), published: { name, enabled, backend: "orders" } });
  const backends = [{ ...entry("orders", true), published: { name: "orders", enabled: true } }];
  const servedTool = { group: "insights", name: "get", backend: "orders" };
  const ctx = {
    backends,
    tools: [published("insights_get"), published("orders_list", false), entry("tickets_get", false)],
    published: { version: "v1", backends: [{ name: "orders" }], tools: [servedTool], apps: [] },
  };
  const notFor = (text: string) => messages(toolChecks(tool({ not_for: text }), ctx));

  it("is fine naming a tool agents get", () => {
    expect(notFor("Looking up clients: use insights_get instead.")).toEqual([]);
  });

  it("warns about a tool agents don't get: unpublished or turned off", () => {
    expect(notFor("Lists: use orders_list.\nTickets: tickets_get.")).toEqual([
      expect.stringMatching(/^not_for: "Not for" names orders_list, which agents don't get\. orders_list is turned off/),
      "not_for: \"Not for\" names tickets_get, which agents don't get. tickets_get is not published.",
    ]);
  });

  it("matches whole words only, and warns when it names the tool itself", () => {
    expect(notFor("orders_list_all and my_tickets_get")).toEqual([]);
    expect(notFor("Use orders_get.")).toEqual(['not_for: "Not for" names this tool itself: name the tool to use instead.']);
  });

  it("checks the tools Prerequisites names too, but not the other sections", () => {
    const named = "A ticket id from tickets_get.";
    expect(messages(toolChecks(tool({ prerequisites: named, use_when: named, output: named }), ctx))).toEqual([
      "prerequisites: \"Prerequisites\" names tickets_get, which agents don't get. tickets_get is not published.",
    ]);
    expect(messages(toolChecks(tool({ prerequisites: "An id from orders_get." }), ctx))).toEqual([]); // "names itself" is about Not for
  });

  it("refuses a section over 1,000 characters, and a description over 4,000", () => {
    expect(notFor("x".repeat(1_001))).toContain('not_for: "Not for" has 1,001 characters: at most 1,000.');
    const long = "x".repeat(1_001);
    expect(messages(toolChecks(tool({ use_when: long, prerequisites: long, output: long })))).toEqual([
      'use_when: "Use when" has 1,001 characters: at most 1,000.',
      'prerequisites: "Prerequisites" has 1,001 characters: at most 1,000.',
      'output: "Returns" has 1,001 characters: at most 1,000.',
    ]);
    // How long the agent's text is with its sections, only the API says (withApiProblems).
    expect(messages(toolChecks(tool({ description: `Get one order. ${"x".repeat(1_100)}` })))).toEqual([]);
    expect(messages(toolChecks(tool({ description: "x".repeat(4_001) })))).toEqual(["description: Description has 4,001 characters: at most 4,000."]);
  });

  it("refuses a tool over 50,000 characters as JSON", () => {
    const checks = toolChecks(tool({ errors: [{ status: 404, contains: null, message: "x".repeat(50_000) }] }));
    expect(messages(checks)).toEqual([": This tool is too large to save. Shorten the argument schema or the templates."]);
  });
});

describe("what the API says publishing would refuse", () => {
  const api = [
    { field: "action_type", message: "Say what the tool does: READ, PREPARE or ACT." },
    { field: "output", message: "The description with its sections is 1,100 characters; the agents' model accepts at most 1,024." },
    { field: "backend", message: "Backend orders is not published." },
  ];

  it("is added as errors, after the checks made here", () => {
    const local = toolChecks(tool({ query: {} })); // one warning
    const all = withApiProblems(local, api);
    expect(all.map((c) => `${c.level} ${c.field}`)).toEqual(["warning input_schema", "error action_type", "error output", "error backend"]);
    expect(new Set(all.map((c) => c.id)).size).toBe(4);
    expect(withApiProblems(local, [])).toBe(local);
  });

  it("leaves out what a check here already says for the field, and what the last save or publish reported", () => {
    const local = toolChecks(tool(), { backends: [] }); // error: the backend does not exist
    expect(messages(withApiProblems(local, api, [api[0]]))).toEqual([
      "backend: The backend orders does not exist.",
      "output: The description with its sections is 1,100 characters; the agents' model accepts at most 1,024.",
    ]);
    // A warning here does not hide the API's error for the same field.
    const warned = toolChecks(tool(), { backends: [entry("orders", false)] });
    expect(messages(withApiProblems(warned, [api[2]]))).toHaveLength(2);
  });
});

describe("backend checks", () => {
  const backend = (fields: Record<string, unknown> = {}) => ({ ...BACKEND_STARTERS[0].build(""), ...fields });

  it("wants an absolute http(s) URL", () => {
    expect(messages(backendChecks(backend({ base_url: "orders.example.com" })))).toEqual([
      "base_url: Base URL must be an absolute http(s) URL, e.g. https://orders.example.com/api.",
    ]);
    expect(messages(backendChecks(backend({ base_url: "ftp://x" })))).toHaveLength(1);
  });

  it("wants scopes for obo and app", () => {
    expect(messages(backendChecks(backend({ auth: "obo", scopes: [] })))).toEqual([expect.stringMatching(/^scopes: Sign-in obo needs at least one scope/)]);
    expect(messages(backendChecks(backend({ auth: "app", scopes: [] })))).toEqual([expect.stringMatching(/^scopes: Sign-in app needs/)]);
  });

  it("wants the NAME of a secret for api_key, never the key", () => {
    expect(messages(backendChecks(backend({ auth: "api_key", scopes: [], api_key_ref: "" })))).toEqual([expect.stringMatching(/^api_key_ref: Sign-in api_key needs the NAME/)]);
    expect(messages(backendChecks(backend({ auth: "api_key", scopes: [], api_key_ref: "sk_live_4f9Q2xT7bL0pZ8vK3mN6" })))).toEqual([expect.stringMatching(/^api_key_ref: This looks like a key itself/)]);
    expect(backendChecks(backend({ auth: "api_key", scopes: [], api_key_ref: "orders_api_key" }))).toEqual([]);
  });

  it("refuses credentials in fixed headers", () => {
    expect(messages(backendChecks(backend({ headers: { Authorization: "Bearer x" } })))).toEqual([expect.stringMatching(/^headers: Do not put credentials/)]);
  });
});

describe("app checks", () => {
  const app = (fields: Record<string, unknown> = {}) => ({ ...APP_STARTERS[0].build(""), ...fields });

  it("wants a name, a title and an absolute http(s) page URL", () => {
    expect(messages(appChecks(app({ name: "Hello", title: " ", html_url: "hello/index.html" })))).toEqual([
      'name: Name "Hello": use lowercase letters, digits and _, starting with a letter.',
      "title: Title is empty: hosts show it as the app's name.",
      "html_url: Page URL must be an absolute http(s) URL, e.g. https://mcp-apps.example.com/hello/index.html.",
    ]);
    expect(messages(appChecks(app({ html_url: "" })))).toEqual(["html_url: Page URL is empty."]);
  });

  it("keeps the title and description within the API's limits", () => {
    expect(messages(appChecks(app({ title: "x".repeat(101), description: "x".repeat(1_025) })))).toEqual([
      "title: Title has 101 characters: at most 100.",
      "description: Description has 1,025 characters: at most 1,024.",
    ]);
  });

  it("takes inline or drawer for where the chat shows it", () => {
    expect(messages(appChecks(app({ display: "drawer" })))).toEqual([]);
    expect(messages(appChecks(app({ display: "modal" })))).toEqual(["display: Shown must be inline or drawer."]);
  });

  it("warns about a page over http, except on this machine", () => {
    expect(messages(appChecks(app({ html_url: "http://apps.example.com/hello/index.html" })))).toEqual([
      "html_url: The page is served over http: fine on your machine, but a host served over https blocks its scripts.",
    ]);
    expect(appChecks(app({ html_url: "http://localhost:5174/hello/index.html" }))).toEqual([]);
  });

  it("checks the tools the page may call against the Tool catalog", () => {
    const tools = [entry("contacts_search", true), entry("insights_get", false), { ...entry("show_hello", true), published: { app: "hello" } }];
    expect(messages(appChecks(app({ tools: ["contacts_search"] }), { tools }))).toEqual([]);
    expect(messages(appChecks(app({ tools: ["insights_get", "orders_gone", "Bad"] }), { tools }))).toEqual([
      "tools: The tool insights_get is not published: the app cannot be published.",
      "tools: The tool orders_gone does not exist.",
      'tools: "Bad" is not a tool name.',
    ]);
    expect(messages(appChecks(app({ tools: Array.from({ length: 21 }, (_, i) => `t${i}`) })))).toEqual(["tools: The page may call at most 20 tools; it lists 21."]);
  });

  it("warns about listing a tool that opens the app, and offers to remove it", () => {
    const tools = [entry("contacts_search", true), { ...entry("show_hello", true), published: { app: "hello" } }];
    const [check] = appChecks(app({ tools: ["show_hello"] }), { tools });
    expect(check.message).toBe("show_hello opens this app, so the page may call it anyway. Listed here, each needs the other published first.");
    expect(check.fix!.apply(app({ tools: ["show_hello"] }))).not.toHaveProperty("tools", expect.anything());
  });
});

describe("tool checks: context variables", () => {
  const contextVariables = [{ name: "user_gpn" }, { name: "user_email" }];

  it("accepts the known ones and names the others, once per field", () => {
    const spec = tool({
      method: "POST",
      body: { advisorGpn: "${context.user_gpn}", by: "${context.user_mail}", again: "${context.user_mail}" },
      headers: { "X-User": "${context.user_email}" },
      errors: [{ status: 403, contains: null, message: "Not for ${context.gpn}." }],
    });
    expect(messages(toolChecks(spec, { contextVariables }))).toEqual([
      "body: ${context.user_mail} is not a context variable. Known: user_gpn, user_email.",
      "errors.0.message: ${context.gpn} is not a context variable. Known: user_gpn, user_email.",
    ]);
  });

  it("checks nothing while the list is unknown (the options have not loaded)", () => {
    expect(messages(toolChecks(tool({ method: "POST", body: { a: "${context.anything}" } })))).toEqual([]);
  });
});
