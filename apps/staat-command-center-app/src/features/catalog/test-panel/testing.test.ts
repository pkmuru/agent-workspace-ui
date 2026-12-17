import { ApiError } from "@staat-app/api-client/http";
import { describe, expect, it } from "vitest";
import { McpHttpError, McpUnreachableError } from "@/features/catalog/mcpApi";
import { appOnlyResult, argFields, argsToSend, explainFailure, explainOutcome, initialArgs, loadRememberedArgs, problemField, rememberArgs, seededArgs, selectInput, syncSuggested, toolCallResult } from "./testing";

const schema = {
  type: "object",
  properties: {
    order_id: { type: "string", description: "The order id", examples: ["A-1001"] },
    include_lines: { type: "boolean", default: false },
    language: { type: "string", enum: ["en", "de"] },
    limit: { type: "integer", default: 10 },
    tags: { type: "array", items: { type: "string" } },
  },
  required: ["order_id"],
};

describe("test arguments", () => {
  it("builds a form from input_schema, with a raw JSON fallback", () => {
    expect(argFields(schema).map((f) => [f.name, f.kind, f.required])).toEqual([
      ["order_id", "string", true],
      ["include_lines", "boolean", false],
      ["language", "enum", false],
      ["limit", "integer", false],
      ["tags", "json", false],
    ]);
    expect(argFields({ type: "object" })).toEqual([]);
  });

  it("pre-fills from the last values used, else defaults and examples", () => {
    const fields = argFields(schema);
    expect(initialArgs(fields, null)).toEqual({ order_id: "A-1001", include_lines: false, limit: 10 });
    expect(initialArgs(fields, { order_id: "A-7", tags: ["x"], gone: 1 })).toEqual({ order_id: "A-7", include_lines: false, limit: 10, tags: ["x"] });
  });

  it("remembers values per tool in localStorage", () => {
    rememberArgs("orders_get", { order_id: "A-9" });
    expect(loadRememberedArgs("orders_get")).toEqual({ order_id: "A-9" });
    expect(loadRememberedArgs("other")).toBeNull();
    localStorage.setItem("agent-workspace.catalogTest.broken", "{");
    expect(loadRememberedArgs("broken")).toBeNull();
  });

  it("leaves unset values out", () => {
    expect(argsToSend({ a: "", b: undefined, c: 0, d: false, e: "x" })).toEqual({ c: 0, d: false, e: "x" });
  });
});

describe("test arguments follow the schema's examples", () => {
  const fieldsOf = (properties: Record<string, unknown>) => argFields({ type: "object", properties });
  const start = (properties: Record<string, unknown>, remembered: Record<string, unknown> | null = null) => {
    const fields = fieldsOf(properties);
    return { values: initialArgs(fields, remembered), seeded: seededArgs(fields, remembered) };
  };

  it("offers every example, and suggests the default before the first example", () => {
    const [message, limit] = fieldsOf({ message: { type: "string", examples: ["Hi", "Bye"] }, limit: { type: "integer", default: 10, examples: [5] } });
    expect(message.examples).toEqual(["Hi", "Bye"]);
    expect(message.suggested).toBe("Hi");
    expect(limit.suggested).toBe(10);
    expect(fieldsOf({ plain: { type: "string" } })[0].examples).toEqual([]);
  });

  it("knows which values came from the schema and which from the last run", () => {
    const fields = fieldsOf({ conv_id: { type: "string", examples: ["c-1"] }, message: { type: "string", examples: ["Hi"] } });
    expect(seededArgs(fields, null)).toEqual({ conv_id: "c-1", message: "Hi" });
    expect(seededArgs(fields, { message: "typed last time" })).toEqual({ conv_id: "c-1" });
  });

  it("a changed example replaces the value the form had filled in", () => {
    const { values, seeded } = start({ message: { type: "string", examples: ["What does the fee depend on?"] } });
    const next = syncSuggested(values, seeded, fieldsOf({ message: { type: "string", examples: ["Hello"] } }));
    expect(next).toEqual({ values: { message: "Hello" }, seeded: { message: "Hello" }, changed: true });
  });

  it("a value the developer typed stays, also an empty one", () => {
    const { seeded } = start({ message: { type: "string", examples: ["old"] }, conv_id: { type: "string", examples: ["c-1"] } });
    const fields = fieldsOf({ message: { type: "string", examples: ["new"] }, conv_id: { type: "string", examples: ["c-2"] } });
    const next = syncSuggested({ message: "mine", conv_id: "" }, seeded, fields);
    expect(next.values).toEqual({ message: "mine", conv_id: "" });
    expect(next.seeded).toEqual({});
    expect(next.changed).toBe(false);
  });

  it("a removed example clears the value the form had filled in", () => {
    const { values, seeded } = start({ message: { type: "string", examples: ["old"] } });
    const next = syncSuggested(values, seeded, fieldsOf({ message: { type: "string" } }));
    expect(next).toEqual({ values: {}, seeded: {}, changed: true });
  });

  it("a renamed or new argument gets its example; the old argument's value is dropped", () => {
    const { values, seeded } = start({ question: { type: "string", examples: ["starter text"] } });
    const fields = fieldsOf({ message: { type: "string", examples: ["Hello"] }, conv_id: { type: "string", examples: ["c-1"] } });
    expect(syncSuggested(values, seeded, fields).values).toEqual({ message: "Hello", conv_id: "c-1" });
  });

  it("a value remembered from the last run stays when the example changes", () => {
    const { values, seeded } = start({ message: { type: "string", examples: ["old"] } }, { message: "from last run" });
    const next = syncSuggested(values, seeded, fieldsOf({ message: { type: "string", examples: ["new"] } }));
    expect(next.values).toEqual({ message: "from last run" });
    expect(next.changed).toBe(false);
  });

  it("nothing changes when the schema's suggestions are the same", () => {
    const properties = { message: { type: "string", examples: ["Hi"] }, tags: { type: "array", examples: [["a", "b"]] } };
    const { values, seeded } = start(properties);
    expect(syncSuggested(values, seeded, fieldsOf(properties))).toEqual({ values, seeded, changed: false });
  });
});

describe("what a failed test means", () => {
  const ctx = { mcpScopesConfigured: true };

  it("401: sign in again, or the missing MCP permission", () => {
    const problem = explainOutcome({ status: 401, body: { ok: false, error: "A valid bearer token for this server is required." } }, ctx);
    expect(problem).toMatchObject({ next: { kind: "signIn" } });
    expect(problem?.detail).toMatch(/delegated permission/);
    expect(explainOutcome({ status: 401, body: { ok: false } }, { mcpScopesConfigured: false })?.detail).toMatch(/mcpScopes .* is empty/);
  });

  it("403: the MCP server's message as is, and that its list is its own", () => {
    for (const [reason, error] of [
      ["no_gpn_claim", "Your token has no 'user_gpn' claim with your GPN, so this server cannot check whether you may test catalog tools."],
      ["not_admin_user", "Your GPN 12345678 is not in catalog.admin_users, so you may not test catalog tools."],
    ]) {
      const problem = explainOutcome({ status: 403, body: { ok: false, reason, error } }, ctx);
      expect(problem?.title).toBe(error);
      expect(problem?.detail).toBe("Who may test is configured on the MCP server (its catalog.admin_users), separately from who may edit the catalog in our API.");
    }
  });

  it("unknown backend: publish it first, with a link", () => {
    const body = { ok: false, error: "The orders service is not configured on this server. (reference 1a2b)", request_id: "1a2b" };
    expect(explainOutcome({ status: 200, body }, ctx)).toMatchObject({ title: "The MCP server does not know the backend orders", next: { kind: "openBackend", backend: "orders" } });
  });

  it("422: the problems per field", () => {
    const body = { ok: false, error: "Invalid test request.", problems: ["tool.path: Value error, must start with /", "tool.errors.0.status: Input should be greater than or equal to 300", "arguments: Input should be a valid dictionary"] };
    expect(explainOutcome({ status: 422, body }, ctx)?.problems).toEqual([
      { field: "path", message: "Value error, must start with /" },
      { field: "errors.0.status", message: "Input should be greater than or equal to 300" },
      { field: "", message: "arguments: Input should be a valid dictionary" },
    ]);
    expect(problemField("no colon")).toEqual({ field: "", message: "no colon" });
  });

  it("a backend error is the agent's message plus a hint from the status", () => {
    const body = { ok: false, error: "There is no order A-9.", trace: { method: "GET", url: "u", request_headers: {}, request_body: null, status: 404 } };
    expect(explainOutcome({ status: 200, body }, ctx)).toMatchObject({ title: "There is no order A-9.", detail: expect.stringMatching(/check the path/) });
    expect(explainOutcome({ status: 200, body: { ok: true, result: 1 } }, ctx)).toBeNull();
  });

  it("network or CORS failure: the URL and cors_origins", () => {
    const problem = explainFailure(new McpUnreachableError("http://localhost:8001", new TypeError("Failed to fetch")), { mcpServerUrl: "http://localhost:8001", origin: "http://localhost:5173" });
    expect(problem.title).toContain("http://localhost:8001");
    expect(problem.detail).toContain("cors_origins includes http://localhost:5173");
    expect(explainFailure(new McpHttpError(500, "500 Internal Server Error"), { mcpServerUrl: "", origin: "" }).title).toBe("The MCP server answered 500");
    const consent = Object.assign(new Error("interaction_required"), { name: "InteractionRequiredAuthError" });
    expect(explainFailure(consent, { mcpServerUrl: "", origin: "" }).next).toEqual({ kind: "signIn" });
  });

  it("our API could not turn the draft into the tool the MCP server gets: the fields to fix", () => {
    const ctx = { mcpServerUrl: "", origin: "" };
    const unreadable = new ApiError(422, "name: String should match pattern", [{ field: "name", message: "String should match pattern" }]);
    expect(explainFailure(unreadable, ctx)).toMatchObject({ title: "Our API could not read this tool", next: { kind: "fixFields" }, problems: unreadable.problems });
    expect(explainFailure(new ApiError(503, "The database is not reachable."), ctx)).toMatchObject({
      detail: "The database is not reachable. The tool did not run.", next: { kind: "none" }, problems: [],
    });
  });
});

describe("Try select input", () => {
  const trace = { method: "GET", url: "u", request_headers: {}, request_body: null, status: 200 };

  it("is the REST response body", () => {
    expect(selectInput({ ok: true, trace: { ...trace, response_body: '{"a": 1}' } }, {}, true)).toEqual({ ok: true, data: { a: 1 } });
    expect(selectInput({ ok: true, trace: { ...trace, response_body: "plain" } }, {}, true).ok).toBe(false);
  });

  it("is the event list for the array decoder, as the MCP server builds it", () => {
    const body = { ok: true, trace: { ...trace, sse_events: [{ event: "step", data: '{"n": 1}', id: null }, { event: null, data: "text", id: null }] } };
    expect(selectInput(body, { sse: { decoder: "array" } }, true)).toEqual({ ok: true, data: [{ event: "step", data: { n: 1 } }, { event: "message", data: "text" }] });
  });

  it("is the result for text streams only when the run had no select", () => {
    const body = { ok: true, result: { answer: "Hi", followups: [] }, trace: { ...trace, sse_events: [] } };
    expect(selectInput(body, { sse: { decoder: "text" } }, false)).toEqual({ ok: true, data: { answer: "Hi", followups: [] } });
    expect(selectInput(body, { sse: { decoder: "text" } }, true).ok).toBe(false);
  });
});

describe("what an app gets from a test", () => {
  it("is the arguments, for a tool without a backend, as the MCP server answers it", () => {
    expect(appOnlyResult("Contacts", { text: "gavinski" })).toEqual({
      content: [{ type: "text", text: 'Shown to the user in the app "Contacts". What the app shows is not returned here.' }],
      structuredContent: { text: "gavinski" },
    });
  });

  it("is the run's result as text, and as JSON when it is an object", () => {
    expect(toolCallResult({ clients: [] })).toEqual({ content: [{ type: "text", text: '{"clients":[]}' }], structuredContent: { clients: [] } });
    expect(toolCallResult([1, 2])).toEqual({ content: [{ type: "text", text: "[1,2]" }] });
    expect(toolCallResult("plain")).toEqual({ content: [{ type: "text", text: "plain" }] });
  });
});
