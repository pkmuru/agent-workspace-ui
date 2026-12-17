import { describe, expect, it } from "vitest";
import { appResource, pageOrigin } from "./appResource";

describe("an app as hosts get it", () => {
  it("is the resource ui://staat/<name>, whose page may load from its own origin", () => {
    const spec = { name: "hello", title: "Hello", description: "Greets.", html_url: "https://apps.example.com/hello/index.html", enabled: true };
    expect(appResource(spec)).toEqual({
      uri: "ui://staat/hello",
      name: "hello",
      title: "Hello",
      description: "Greets.",
      mimeType: "text/html;profile=mcp-app",
      _meta: { ui: { csp: { resourceDomains: ["https://apps.example.com"] } } },
    });
  });

  it("has no description or origin when the spec has none", () => {
    const resource = appResource({ name: "x", title: "X", description: "", html_url: "not a url" });
    expect(resource).not.toHaveProperty("description");
    expect(resource._meta).toEqual({ ui: { csp: { resourceDomains: [] } } });
  });

  it("says so when the chat shows it in the drawer at first", () => {
    const resource = appResource({ name: "x", title: "X", html_url: "https://apps.example.com/x/index.html", display: "drawer" });
    expect(resource._meta).toEqual({ ui: { csp: { resourceDomains: ["https://apps.example.com"] } }, "staat/display": "drawer" });
  });

  it("lists the tools the page may call, when it may call any", () => {
    const resource = appResource({ name: "contacts", title: "Contacts", html_url: "https://apps.example.com/contacts/index.html", tools: ["contacts_search"] });
    expect(resource._meta).toEqual({ ui: { csp: { resourceDomains: ["https://apps.example.com"] } }, "staat/tools": ["contacts_search"] });
    expect(appResource({ name: "x", title: "X", html_url: "https://apps.example.com/x/index.html", tools: [] })._meta).not.toHaveProperty("staat/tools");
  });

  it("takes only absolute http(s) page URLs", () => {
    expect(pageOrigin("http://localhost:5174/hello/index.html")).toBe("http://localhost:5174");
    expect(pageOrigin("ftp://apps.example.com/x")).toBeNull();
    expect(pageOrigin("/hello/index.html")).toBeNull();
    expect(pageOrigin(undefined)).toBeNull();
  });
});
