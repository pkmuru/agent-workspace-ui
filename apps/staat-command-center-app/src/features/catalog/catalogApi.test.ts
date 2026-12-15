import { ApiError } from "@staat-app/api-client/http";
import { afterEach, describe, expect, it, vi } from "vitest";
import { APP_STARTERS, TOOL_STARTERS } from "@/features/catalog/spec/starters";
import {
  checkTool,
  convertOpenApiOperation,
  deleteEntry,
  getCatalogAccess,
  getEntry,
  getOptions,
  getPublished,
  getRegister,
  listEntries,
  listOpenApiOperations,
  listRevisions,
  listSkillLinks,
  publishEntry,
  restoreRevision,
  saveDraft,
  unpublishEntry,
} from "./catalogApi";
import { McpHttpError, McpUnreachableError, getMcpHealth, runCatalogTest } from "./mcpApi";

const token = async () => "token-abc";
const spec = TOOL_STARTERS[0].build("orders");
const entry = {
  name: "orders_get",
  draft: spec,
  published: null,
  state: "draft",
  updatedBy: "oid-1",
  updatedByName: "Anna Admin",
  updatedAt: "2026-11-27T10:00:00Z",
  publishedBy: null,
  publishedByName: null,
  publishedAt: null,
  agentDescription: "Get one order by its id.\n\nUse this tool when:\nThe user names an order id.",
};
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });

function stubFetch(...responses: (Response | Error)[]) {
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => {
    const next = responses.shift()!;
    if (next instanceof Error) throw next;
    return next;
  });
  vi.stubGlobal("fetch", fetch);
  const call = (i: number) => {
    const [url, init] = fetch.mock.calls[i];
    return { url, method: init?.method ?? "GET", headers: new Headers(init?.headers), body: init?.body ? JSON.parse(String(init.body)) : undefined };
  };
  return { fetch, call };
}

afterEach(() => vi.unstubAllGlobals());

describe("catalog API client", () => {
  it("lists backends and tools, and reads one entry", async () => {
    const { call } = stubFetch(json({ items: [entry] }), json({ items: [] }), json(entry));
    expect(await listEntries("tools", token)).toEqual([entry]);
    expect(call(0).url).toMatch(/\/api\/catalog\/tools$/);
    expect(call(0).headers.get("Authorization")).toBe("Bearer token-abc");
    expect(await listEntries("backends", token)).toEqual([]);
    expect(call(1).url).toMatch(/\/api\/catalog\/backends$/);
    expect(await getEntry("tools", "orders_get", token)).toEqual(entry);
    expect(call(2).url).toMatch(/\/api\/catalog\/tools\/orders_get$/);
  });

  it("saves a draft with PUT and the spec as the body", async () => {
    const { call } = stubFetch(json(entry));
    await saveDraft("tools", "orders_get", spec, token);
    expect(call(0)).toMatchObject({ method: "PUT", body: spec });
    expect(call(0).headers.get("Content-Type")).toBe("application/json");
  });

  it("publishes, unpublishes, restores and deletes", async () => {
    const published = { ...entry, published: spec, state: "published", publishedBy: "oid-1", publishedByName: "Anna Admin", publishedAt: "2026-11-27T10:01:00Z" };
    const { call } = stubFetch(json(published), json(entry), json(entry), new Response(null, { status: 204 }));
    expect(await publishEntry("tools", "orders_get", token)).toMatchObject({ state: "published", publishedByName: "Anna Admin" });
    expect(call(0)).toMatchObject({ method: "POST" });
    expect(call(0).url).toMatch(/\/tools\/orders_get\/publish$/);
    await unpublishEntry("backends", "orders", token);
    expect(call(1).url).toMatch(/\/backends\/orders\/unpublish$/);
    await restoreRevision("tools", "orders_get", 3, token);
    expect(call(2).url).toMatch(/\/tools\/orders_get\/revisions\/3\/restore$/);
    await expect(deleteEntry("tools", "orders_get", token)).resolves.toBeUndefined();
    expect(call(3).method).toBe("DELETE");
  });

  it("lists revisions and reads the published catalog", async () => {
    stubFetch(
      json({ items: [{ version: 2, spec, publishedBy: "oid-1", publishedByName: "", publishedAt: "2026-11-27T10:00:00Z" }] }),
      json({ version: "abc123", backends: [], tools: [spec] }),
    );
    expect((await listRevisions("tools", "orders_get", token))[0]).toMatchObject({ version: 2, publishedByName: "" });
    expect((await getPublished(token)).version).toBe("abc123");
  });

  it("saves, publishes and lists apps of the App catalog under /api/catalog/apps", async () => {
    const app = APP_STARTERS[0].build("");
    const appEntry = { ...entry, name: "hello", draft: app, agentDescription: null };
    const { call } = stubFetch(json(appEntry), json({ ...appEntry, published: app, state: "published" }), json({ items: [appEntry] }));
    await saveDraft("apps", "hello", app, token);
    expect(call(0)).toMatchObject({ method: "PUT", body: app });
    expect(call(0).url).toMatch(/\/api\/catalog\/apps\/hello$/);
    expect(await publishEntry("apps", "hello", token)).toMatchObject({ state: "published" });
    expect(call(1).url).toMatch(/\/api\/catalog\/apps\/hello\/publish$/);
    expect(await listEntries("apps", token)).toEqual([appEntry]);
    expect(call(2).url).toMatch(/\/api\/catalog\/apps$/);
  });

  it("reads the published catalog of an API without the App catalog as having no apps", async () => {
    stubFetch(json({ version: "abc123", backends: [], tools: [] }), json({ version: "def456", backends: [], tools: [], apps: [{ name: "hello" }] }));
    expect((await getPublished(token)).apps).toEqual([]);
    expect((await getPublished(token)).apps).toEqual([{ name: "hello" }]);
  });

  it("an entry from an API without agentDescription reads as null", async () => {
    const { agentDescription: _, ...older } = entry;
    stubFetch(json(older));
    expect((await getEntry("tools", "orders_get", token)).agentDescription).toBeNull();
  });

  it("asks the API what a draft is served as and what publishing would refuse", async () => {
    const served = { name: "get", group: "orders", description: "Get one order by its id.\n\nUse this tool when:\nThe user names an order id." };
    const answer = { served, descriptionLength: 74, descriptionLimit: 1024, problems: [{ field: "action_type", message: "Say what the tool does: READ, PREPARE or ACT." }] };
    const { call } = stubFetch(json(answer), json({ detail: [{ loc: ["body", "name"], msg: "String should match pattern", type: "string_pattern_mismatch" }] }, 422));
    expect(await checkTool(spec, token)).toEqual(answer);
    expect(call(0)).toMatchObject({ method: "POST", body: spec });
    expect(call(0).url).toMatch(/\/api\/catalog\/tools\/check$/);
    // A draft the API cannot read at all: the fields are on the error.
    await expect(checkTool({ ...spec, name: "Get" }, token)).rejects.toMatchObject({ status: 422, problems: [{ field: "name", message: "String should match pattern" }] });
  });

  it("reads the choices of the classification fields and the context variables", async () => {
    const older = { actionTypes: ["READ", "PREPARE", "ACT"], sensitivityLevels: ["Internal", "Confidential"], descriptionLimit: 1024 };
    const options = { ...older, contextVariables: [{ name: "user_gpn", description: "The signed-in user's GPN" }] };
    const { call } = stubFetch(json(options), json(older));
    expect(await getOptions(token)).toEqual(options);
    expect(call(0).url).toMatch(/\/api\/catalog\/options$/);
    expect(await getOptions(token)).toEqual({ ...older, contextVariables: [] }); // an API older than context variables
  });

  it("downloads the register as text, in the format asked for", async () => {
    const { call } = stubFetch(new Response("tools:\n- name: orders_get\n", { headers: { "Content-Type": "application/yaml" } }), json({ detail: "Not authenticated" }, 401));
    expect(await getRegister("yaml", token)).toBe("tools:\n- name: orders_get\n");
    expect(call(0).url).toMatch(/\/api\/catalog\/register\?format=yaml$/);
    expect(call(0).headers.get("Authorization")).toBe("Bearer token-abc");
    await expect(getRegister("json", token)).rejects.toMatchObject({ status: 401, message: "Not authenticated" });
  });

  it("reads every skill's linked tools from GET /api/skills", async () => {
    const skill = { name: "contacts", description: "Find people.", state: "published", publishedRevision: 2, tools: ["orders_get"], updatedBy: "oid-1" };
    const { call } = stubFetch(json({ items: [skill, { ...skill, name: "old", state: "draft", tools: undefined }] }));
    expect(await listSkillLinks(token)).toEqual([
      { name: "contacts", state: "published", tools: ["orders_get"] },
      { name: "old", state: "draft", tools: [] },
    ]);
    expect(call(0).url).toMatch(/\/api\/skills$/);
  });

  it("puts the publish problems ({field, message}) on the error", async () => {
    stubFetch(json({ detail: [
      { field: "backend", message: "The backend orders is not published." },
      { field: "path", message: "{line} is not a property of input_schema." },
    ] }, 422));
    const error = await publishEntry("tools", "orders_get", token).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 422,
      message: "backend: The backend orders is not published. (and 1 more)",
      problems: [
        { field: "backend", message: "The backend orders is not published." },
        { field: "path", message: "{line} is not a property of input_schema." },
      ],
    });
  });

  it("puts FastAPI's body validation ({loc, msg}) on the error, as fields of the spec", async () => {
    stubFetch(json({ detail: [
      { type: "string_pattern_mismatch", loc: ["body", "path"], msg: "String should match pattern '^/'", input: "orders" },
      { type: "less_than_equal", loc: ["body", "errors", 0, "status"], msg: "Input should be less than or equal to 599" },
      { type: "value_error", loc: ["body"], msg: "Value error, group_name must be at most 64 characters" },
    ] }, 422));
    const error = (await saveDraft("tools", "orders_get", spec, token).catch((e: unknown) => e)) as ApiError;
    expect(error.problems).toEqual([
      { field: "path", message: "String should match pattern '^/'" },
      { field: "errors.0.status", message: "Input should be less than or equal to 599" },
      { field: "", message: "group_name must be at most 64 characters" },
    ]);
    expect(error.message).toBe("path: String should match pattern '^/' (and 2 more)");
  });

  it("keeps the API's 403 text as is (no GPN claim, or not in catalog.admin_users)", async () => {
    stubFetch(json({ detail: "You are not in catalog.admin_users." }, 403));
    await expect(saveDraft("tools", "orders_get", spec, token)).rejects.toMatchObject({ status: 403, message: "You are not in catalog.admin_users.", problems: [] });
  });

  it("keeps the string detail of a 409 as the message, without problems", async () => {
    stubFetch(json({ detail: "The tool orders_get uses this backend." }, 409));
    const error = (await deleteEntry("backends", "orders", token).catch((e: unknown) => e)) as ApiError;
    expect(error).toMatchObject({ status: 409, message: "The tool orders_get uses this backend.", problems: [] });
  });

  it("rejects an answer that does not fit the schema", async () => {
    stubFetch(json({ items: [{ ...entry, state: "unknown" }] }));
    await expect(listEntries("tools", token)).rejects.toThrow();
  });
});

describe("OpenAPI import", () => {
  // The API's own texts (app/catalog_openapi.py in agent-workspace-api).
  const SSE_WARNING = "The answer is an event stream: check the SSE decoder (text, typed or array).";
  const SWAGGER = "This is Swagger 2.0: convert it to OpenAPI 3 first, e.g. with swagger2openapi.";
  const operations = {
    title: "Orders API",
    version: "1.2.0",
    server: "https://orders.example.com/api/v1",
    security: ["entra (oauth2): use obo, with api://orders/access_as_user"],
    suggestedBackend: "orders_api",
    operations: [
      { id: "GET /orders/{id}", method: "GET", path: "/orders/{id}", operationId: "getOrder", summary: "Get an order", tags: ["orders"], deprecated: false, toolName: "orders_get_order", unsupported: null },
      { id: "POST /files", method: "POST", path: "/files", toolName: "api_post_files", unsupported: "its body is multipart/form-data, and the MCP server sends JSON only" },
    ],
  };

  it("posts the spec text and reads the endpoints (missing optional fields filled)", async () => {
    const { call } = stubFetch(json(operations));
    const doc = await listOpenApiOperations("openapi: 3.1.0", token);
    expect(call(0)).toMatchObject({ method: "POST", body: { spec: "openapi: 3.1.0" } });
    expect(call(0).url).toMatch(/\/api\/catalog\/openapi\/operations$/);
    expect(doc.operations[0]).toMatchObject({ id: "GET /orders/{id}", toolName: "orders_get_order", unsupported: null });
    expect(doc.operations[1]).toMatchObject({ operationId: null, summary: null, tags: [], deprecated: false, unsupported: "its body is multipart/form-data, and the MCP server sends JSON only" });
  });

  it("converts one endpoint for a backend that need not exist yet", async () => {
    const tool = { ...spec, backend: "orders_api" };
    const { call } = stubFetch(json({ tool, warnings: [SSE_WARNING] }));
    const result = await convertOpenApiOperation("{}", "GET /orders/{id}", "orders_api", token);
    expect(call(0)).toMatchObject({ method: "POST", body: { spec: "{}", operation: "GET /orders/{id}", backend: "orders_api" } });
    expect(call(0).url).toMatch(/\/api\/catalog\/openapi\/tool$/);
    expect(result.tool).toMatchObject({ backend: "orders_api", method: "GET", path: "/orders/{order_id}" });
    expect(result.warnings).toEqual([SSE_WARNING]);
  });

  it("keeps the API's 422 text (a spec it cannot read)", async () => {
    stubFetch(json({ detail: SWAGGER }, 422));
    await expect(listOpenApiOperations("swagger: '2.0'", token)).rejects.toMatchObject({ status: 422, message: SWAGGER });
  });

  it("rejects a tool that does not fit the spec schema", async () => {
    stubFetch(json({ tool: { ...spec, method: "HEAD" }, warnings: [] }));
    await expect(convertOpenApiOperation("{}", "HEAD /orders", "orders", token)).rejects.toThrow();
  });
});

describe("catalog access", () => {
  it("uses GET /api/catalog/access when the API has it", async () => {
    const { call } = stubFetch(json({ canEdit: true, reason: null }));
    expect(await getCatalogAccess(token)).toEqual({ canEdit: true, reason: null, source: "api" });
    expect(call(0).url).toMatch(/\/api\/catalog\/access$/);
  });

  it("without that route (404), the catalog is read-only once the backends list answers", async () => {
    const { call } = stubFetch(json({ detail: "Not Found" }, 404), json({ items: [] }));
    expect(await getCatalogAccess(token)).toEqual({ canEdit: false, reason: expect.stringContaining("no GET /api/catalog/access"), source: "missing" });
    expect(call(1).url).toMatch(/\/api\/catalog\/backends$/);
    stubFetch(json({ canEdit: false, reason: "You are not in catalog.admin_users." }));
    expect(await getCatalogAccess(token)).toEqual({ canEdit: false, reason: "You are not in catalog.admin_users.", source: "api" });
  });

  it("rejects when the catalog cannot be read at all", async () => {
    stubFetch(json({ detail: "Missing required scope" }, 403));
    await expect(getCatalogAccess(token)).rejects.toMatchObject({ status: 403 });
    stubFetch(json({ detail: "Not Found" }, 404), json({ detail: "Not Found" }, 404));
    await expect(getCatalogAccess(token)).rejects.toMatchObject({ status: 404 });
  });
});

describe("MCP server client", () => {
  const trace = { method: "GET", url: "https://orders.example.com/api/orders/A-1", request_headers: { authorization: "[redacted]" }, request_body: null, status: 200, response_body: '{"id":"A-1"}', duration_ms: 42 };

  it("posts the tool and arguments to /catalog/test with the MCP token", async () => {
    const { call } = stubFetch(json({ ok: true, result: { id: "A-1" }, error: null, request_id: "r1", trace }));
    const outcome = await runCatalogTest(spec, { order_id: "A-1" }, async () => "mcp-token");
    expect(outcome).toMatchObject({ status: 200, body: { ok: true, result: { id: "A-1" }, request_id: "r1" } });
    expect(call(0).url).toMatch(/\/catalog\/test$/);
    expect(call(0).method).toBe("POST");
    expect(call(0).headers.get("Authorization")).toBe("Bearer mcp-token");
    expect(call(0).body).toEqual({ tool: spec, arguments: { order_id: "A-1" } });
  });

  it("resolves 401, 403 and 422 (JSON, without a trace)", async () => {
    stubFetch(
      json({ ok: false, error: "A valid bearer token for this server is required." }, 401),
      json({ ok: false, reason: "not_admin_user", error: "Your GPN 12345678 is not in catalog.admin_users, so you may not test catalog tools." }, 403),
      json({ ok: false, error: "Invalid test request.", problems: ["tool.path: String should match pattern"] }, 422),
    );
    expect(await runCatalogTest(spec, {}, token)).toMatchObject({ status: 401, body: { ok: false } });
    expect(await runCatalogTest(spec, {}, token)).toMatchObject({ status: 403, body: { ok: false, reason: "not_admin_user", error: expect.stringContaining("catalog.admin_users") } });
    expect((await runCatalogTest(spec, {}, token)).body.problems).toEqual(["tool.path: String should match pattern"]);
  });

  it("says when the server cannot be reached (down, wrong URL or CORS)", async () => {
    stubFetch(new TypeError("Failed to fetch"));
    await expect(runCatalogTest(spec, {}, token)).rejects.toBeInstanceOf(McpUnreachableError);
  });

  it("explains a 404 from a server without the catalog", async () => {
    stubFetch(new Response("Not Found", { status: 404, statusText: "Not Found" }));
    const error = await runCatalogTest(spec, {}, token).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(McpHttpError);
    expect((error as Error).message).toMatch(/catalog\.enabled/);
  });

  it("reads /health with the catalog version", async () => {
    stubFetch(json({ status: "ok", name: "staat-assist", version: "0.4.0", catalog: { state: "ok", version: "abc", tools: 3, checked_at: "2026-11-27T10:00:00+00:00" } }));
    expect((await getMcpHealth()).catalog).toMatchObject({ version: "abc", tools: 3 });
  });
});
