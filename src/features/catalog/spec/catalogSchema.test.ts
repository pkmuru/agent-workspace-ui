import { describe, expect, it } from "vitest";
import {
  CatalogRevisionSchema,
  BackendSpecSchema,
  CatalogAccessSchema,
  CatalogEntrySchema,
  McpHealthSchema,
  TestResponseSchema,
  ToolSpecSchema,
} from "./catalogSchema";

// A tool and a backend as the API stores them (ToolSpec and BackendSpec in agent-workspace-api's app/schemas.py).
const exampleTool = {
  name: "get",
  group: "orders",
  description: "Get one order by its id.",
  use_when: "The user names an order id, such as A-1001.",
  not_for: "Listing or searching orders: ask the assistant instead.\nChanging or cancelling an order.",
  prerequisites: "An order id: one the user gave, or one from orders_search.",
  output: "The order's status, amount and customer.",
  sensitivity: "Internal",
  action_type: "READ",
  annotations: { readOnlyHint: true },
  enabled: true,
  input_schema: { type: "object", properties: { order_id: { type: "string" } }, required: ["order_id"] },
  backend: "orders",
  method: "GET",
  path: "/orders/{order_id}",
  mode: "rest",
  sse: null,
  query: { lines: "${args.include_lines}" },
  body: null,
  headers: null,
  select: "{id: id}",
  errors: [{ status: 404, contains: null, message: "There is no order with this id." }],
};
const exampleBackend = {
  name: "orders",
  base_url: "https://orders.example.com/api",
  auth: "app",
  scopes: ["api://orders/.default"],
  api_key_ref: "",
  api_key_header: "X-Api-Key",
  headers: { Accept: "application/json" },
  timeout_seconds: 10.0,
  stream_idle_timeout_seconds: 120.0,
  stream_total_timeout_seconds: 300.0,
  endpoints: { order: "/orders/{order_id}" },
  probe_path: "",
  enabled: true,
};

describe("catalog schemas", () => {
  it("read the API's example specs unchanged", () => {
    expect(ToolSpecSchema.parse(exampleTool)).toEqual(exampleTool);
    expect(BackendSpecSchema.parse(exampleBackend)).toEqual(exampleBackend);
  });

  it("fill in the API's defaults", () => {
    const tool = ToolSpecSchema.parse({ name: "get", group: "x", description: "d", backend: "b", method: "GET", path: "/" });
    // The API leaves an empty section and classification out of the stored spec.
    expect(tool).toMatchObject({ use_when: "", not_for: "", prerequisites: "", output: "", sensitivity: "", action_type: null, mode: "rest", sse: null, query: null, headers: null, select: null, errors: [], enabled: true, input_schema: { type: "object", properties: {} } });
    expect(BackendSpecSchema.parse({ name: "b", base_url: "https://x" })).toMatchObject({ auth: "obo", timeout_seconds: 30, api_key_header: "X-Api-Key" });
  });

  it("keep fields they do not know (a newer API's), and refuse wrong ones", () => {
    expect(ToolSpecSchema.parse({ ...exampleTool, future_field: 1 })).toHaveProperty("future_field", 1);
    expect(() => ToolSpecSchema.parse({ ...exampleTool, method: "FETCH" })).toThrow();
    expect(() => ToolSpecSchema.parse({ ...exampleTool, name: "Get" })).toThrow();
    expect(() => BackendSpecSchema.parse({ ...exampleBackend, auth: "basic" })).toThrow();
  });

  it("read a catalog entry with camelCase fields", () => {
    const entry = { name: "orders_get", draft: exampleTool, published: exampleTool, state: "published", updatedBy: "oid", updatedByName: "Anna Admin", updatedAt: "2026-11-27T10:00:00Z", publishedBy: "oid", publishedByName: "", publishedAt: "2026-11-27T10:00:00Z", agentDescription: "Get one order by its id." };
    expect(CatalogEntrySchema.parse(entry)).toEqual(entry);
    expect(CatalogEntrySchema.parse({ ...entry, agentDescription: undefined }).agentDescription).toBeNull(); // a backend, or an older API
    expect(CatalogEntrySchema.parse({ ...entry, published: null, state: "draft", publishedBy: null, publishedByName: null, publishedAt: null }).publishedByName).toBeNull();
    expect(() => CatalogEntrySchema.parse({ ...entry, updatedBy: undefined, updated_by: "oid" })).toThrow();
    expect(() => CatalogEntrySchema.parse({ ...entry, updatedByName: undefined })).toThrow();
  });

  it("read a revision with the publisher's name", () => {
    const revision = { version: 1, spec: exampleTool, publishedBy: "oid", publishedByName: "Anna Admin", publishedAt: "2026-11-27T10:00:00Z" };
    expect(CatalogRevisionSchema.parse(revision)).toEqual(revision);
    expect(() => CatalogRevisionSchema.parse({ ...revision, publishedByName: null })).toThrow();
  });

  it("read access in either casing", () => {
    expect(CatalogAccessSchema.parse({ canEdit: false, reason: "Your token has no user_gpn claim." })).toEqual({ canEdit: false, reason: "Your token has no user_gpn claim." });
    expect(CatalogAccessSchema.parse({ canEdit: true, reason: null })).toEqual({ canEdit: true, reason: null });
    expect(CatalogAccessSchema.parse({ can_edit: true })).toEqual({ canEdit: true, reason: null });
    expect(CatalogAccessSchema.parse({})).toEqual({ canEdit: false, reason: null });
  });

  it("read the MCP server's health with and without the catalog", () => {
    expect(McpHealthSchema.parse({ status: "ok", name: "staat-assist", version: "0.4.0" }).catalog).toBeUndefined();
    expect(McpHealthSchema.parse({ status: "ok", catalog: { state: "starting", version: null, tools: 0, checked_at: null } }).catalog?.state).toBe("starting");
  });

  it("read test responses: a REST run, an SSE run, and the error shapes", () => {
    const rest = { ok: false, result: null, error: "There is no order A-9.", request_id: "abc", trace: { method: "GET", url: "https://x/orders/A-9", request_headers: { authorization: "[redacted]" }, request_body: null, status: 404, response_body: "{}", duration_ms: 12 } };
    expect(TestResponseSchema.parse(rest)).toEqual(rest);
    const sse = { ok: true, result: { answer: "Hi", followups: [] }, error: null, request_id: "def", trace: { method: "POST", url: "https://x/ask", request_headers: {}, request_body: "{}", status: 200, sse_events: [{ event: "message", data: '{"delta": "Hi"}', id: null }], duration_ms: 80 } };
    expect(TestResponseSchema.parse(sse).trace?.sse_events).toHaveLength(1);
    expect(TestResponseSchema.parse({ ok: false, error: "Invalid test request.", problems: ["tool: Field required"] }).problems).toEqual(["tool: Field required"]);
  });
});
