import { describe, expect, it } from "vitest";
import type { ToolCallView } from "@/lib/agent-server/agentTypes";
import { displayOf, mayCall, toolResultOf, withCsp } from "./appHosting";

const call = (fields: Partial<ToolCallView>): ToolCallView => ({
  id: "c1", name: "hello_greet", argsText: "{}", args: { name: "Ada" }, status: "complete", declined: false, ...fields,
});

describe("mayCall", () => {
  const tools = new Map([["contacts_search", "ui://staat/contacts"], ["hello_greet", "ui://staat/hello"]]);

  it("lets a page call only the tools linked to its app", () => {
    expect(mayCall("contacts_search", "ui://staat/contacts", tools)).toBe(true);
    expect(mayCall("hello_greet", "ui://staat/contacts", tools)).toBe(false);
    expect(mayCall("payments_send", "ui://staat/contacts", tools)).toBe(false);
    expect(mayCall("contacts_search", "ui://staat/contacts", undefined)).toBe(false);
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
