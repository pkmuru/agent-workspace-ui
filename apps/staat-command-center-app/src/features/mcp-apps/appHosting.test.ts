import { describe, expect, it } from "vitest";
import type { ToolCallView } from "@/lib/agent-server/agentTypes";
import { appUriFor, displayOf, errorMessage, mayCall, pageToolsOf, toolResultOf, withCsp } from "./appHosting";

const call = (fields: Partial<ToolCallView>): ToolCallView => ({
  id: "c1", name: "hello_greet", argsText: "{}", args: { name: "Ada" }, status: "complete", declined: false, ...fields,
});

describe("appUriFor", () => {
  const tools = new Map([["hello_greet", "ui://staat/hello"], ["staat_insights", "ui://staat/insights"]]);

  it("finds the tool the agent calls by its key for the server and the tool's own name", () => {
    expect(appUriFor("staat_hello_greet", tools, "staat")).toBe("ui://staat/hello");
    expect(appUriFor("staat_staat_insights", tools, "staat")).toBe("ui://staat/insights"); // a tool named staat_insights
    expect(appUriFor("staat_orders_get", tools, "staat")).toBeUndefined();
  });

  it("matches nothing else: not another server's tool of the same name, nor the bare name", () => {
    expect(appUriFor("crm_hello_greet", tools, "staat")).toBeUndefined();
    expect(appUriFor("hello_greet", tools, "staat")).toBeUndefined();
  });

  it("takes the tools' own names from an agent that does not prefix them", () => {
    expect(appUriFor("hello_greet", tools, "")).toBe("ui://staat/hello");
    expect(appUriFor("staat_hello_greet", tools, "")).toBeUndefined();
  });
});

describe("mayCall", () => {
  // The tools that open an app: show_contacts opens contacts, hello_greet opens hello.
  const tools = new Map([["show_contacts", "ui://staat/contacts"], ["hello_greet", "ui://staat/hello"]]);
  const contacts = { uri: "ui://staat/contacts", tools: ["contacts_search"] };

  it("lets a page call the tools its app lists and the tools that open it", () => {
    expect(mayCall("contacts_search", contacts, tools)).toBe(true);
    expect(mayCall("show_contacts", contacts, tools)).toBe(true);
    expect(mayCall("contacts_search", contacts, undefined)).toBe(true);
  });

  it("refuses every other tool", () => {
    expect(mayCall("hello_greet", contacts, tools)).toBe(false);
    expect(mayCall("payments_send", contacts, tools)).toBe(false);
    expect(mayCall("show_contacts", { uri: "ui://staat/contacts", tools: [] }, undefined)).toBe(false);
  });
});

describe("pageToolsOf", () => {
  it("takes the names the MCP server lists for the page, and nothing else", () => {
    expect(pageToolsOf({ "staat/tools": ["contacts_search", 3, "", null, "insights_get"] })).toEqual(["contacts_search", "insights_get"]);
    expect(pageToolsOf({ "staat/tools": "contacts_search" })).toEqual([]);
    expect(pageToolsOf(undefined)).toEqual([]);
  });
});

describe("errorMessage", () => {
  it("is the result's text, or a sentence when it has none", () => {
    expect(errorMessage({ content: [{ type: "text", text: "No such client." }], isError: true })).toBe("No such client.");
    expect(errorMessage({ content: [], isError: true })).toBe("The tool answered with an error.");
  });
});

describe("toolResultOf", () => {
  const greeting = { greeting: "Hello, Ada!", servedAt: "2026-12-16T10:00:00Z" };

  it("takes the JSON from the artifact the MCP adapter keeps", () => {
    const result = toolResultOf(call({ resultText: "Hello", artifact: { structured_content: greeting } }));
    expect(result).toEqual({ content: [{ type: "text", text: "Hello" }], structuredContent: greeting });
  });

  it("falls back to the text when it is a JSON object", () => {
    expect(toolResultOf(call({ resultText: JSON.stringify(greeting), result: greeting })).structuredContent).toEqual(greeting);
    expect(toolResultOf(call({ resultText: "[1, 2]", result: [1, 2] })).structuredContent).toBeUndefined();
  });
});

describe("displayOf", () => {
  it("is the drawer only when the MCP server says so", () => {
    expect(displayOf({ "staat/display": "drawer", ui: {} })).toBe("drawer");
    expect(displayOf({ ui: {} })).toBe("inline");
    expect(displayOf(undefined)).toBe("inline");
  });
});

describe("withCsp", () => {
  it("puts the policy first in the head and allows only the named origins", () => {
    const html = withCsp('<!doctype html><html><head><title>Hello</title></head></html>', {
      resourceDomains: ["http://localhost:5174", "https://x.example; script-src *"],
    });
    expect(html).toMatch(/^<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="[^"]+"><title>/);
    const policy = /content="([^"]+)"/.exec(html)?.[1] ?? "";
    expect(policy).toContain("script-src http://localhost:5174;");
    expect(policy).toContain("connect-src 'none'");
    expect(policy).not.toContain("x.example");
  });

  it("allows nothing without a CSP, and copes with a page without a head", () => {
    const html = withCsp("<p>hi</p>", undefined);
    expect(html.startsWith('<meta http-equiv="Content-Security-Policy"')).toBe(true);
    expect(html).toContain("script-src 'none'");
  });
});
