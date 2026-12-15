import { describe, expect, it } from "vitest";
import { buildRequest, contextPlaceholders, pathParams, pyJson, quotePathValue, render, renderHeaders } from "./template";

// The same cases as staat-mcp's tests/test_catalog_specs.py ("templates" and "one call").

describe("render (staat-mcp catalog/specs.py)", () => {
  it("keeps the argument's type for a whole value", () => {
    const args = { limit: 5, flag: false, ids: [1, 2], filter: { a: 1 } };
    const template = { top: "${args.limit}", flag: "${args.flag}", ids: "${args.ids}", f: "${args.filter}" };
    expect(render(template, args)).toEqual({ top: 5, flag: false, ids: [1, 2], f: { a: 1 } });
  });

  it("interpolates the argument as text inside a string", () => {
    const args = { name: "Muster AG", n: 3, ok: true };
    expect(render("Customer ${args.name}, ${args.n} orders, ok=${args.ok}", args)).toBe("Customer Muster AG, 3 orders, ok=true");
    expect(render("id-${args.missing}", {})).toBe("id-");
    // Lists and objects as Python's json.dumps writes them.
    expect(render("ids ${args.ids}", { ids: [1, 2] })).toBe("ids [1, 2]");
    expect(render("f ${args.f}", { f: { a: "ü" } })).toBe('f {"a": "ü"}');
  });

  it("drops empty values at every level, but keeps 0 and false", () => {
    const template = {
      customer: "${args.customer}",
      status: "${args.status}",
      fixed: "always",
      zero: "${args.zero}",
      nested: { a: "${args.a}" },
      list: ["${args.a}", "x", "${args.b}"],
    };
    expect(render(template, { status: "", zero: 0, b: "y" })).toEqual({ fixed: "always", zero: 0, list: ["x", "y"] });
    expect(render({ off: "${args.off}" }, { off: false })).toEqual({ off: false });
  });

  it("leaves non-string scalars and unsupported references as they are", () => {
    expect(render({ n: 3, b: true, x: null }, {})).toEqual({ n: 3, b: true });
    // ${args.x.y} is not a reference: the server sends it literally.
    expect(render("${args.x.y}", { x: { y: 1 } })).toBe("${args.x.y}");
  });

  it("renders headers as text", () => {
    expect(renderHeaders({ "X-Top": "${args.n}", "X-Gone": "${args.no}" }, { n: 5 })).toEqual({ "X-Top": "5" });
    expect(renderHeaders(null, {})).toEqual({});
  });

  it("fills context variables by the same rules, never from an argument of the same name", () => {
    const context = { user_gpn: "012323", user_email: "jane@example.com", user_upn: null };
    const template = {
      advisorGpn: "${context.user_gpn}", // the whole value: as is, a GPN stays a string
      note: "for ${context.user_email} (${args.user_gpn})",
      upn: "${context.user_upn}", // the token has no such claim: left out, like an empty argument
      other: "${context.unknown}", // not a context variable: left out too
    };
    expect(render(template, { user_gpn: "99999999" }, context)).toEqual({ advisorGpn: "012323", note: "for jane@example.com (99999999)" });
    expect(render(template, {})).toEqual({ note: "for  ()" }); // no context: every value left out
    expect(renderHeaders({ "X-User": "${context.user_email}", "X-Upn": "${context.user_upn}" }, {}, context)).toEqual({ "X-User": "jane@example.com" });
  });

  it("writes JSON like Python", () => {
    expect(pyJson({ a: [1, "b"], c: null, d: true })).toBe('{"a": [1, "b"], "c": null, "d": true}');
  });
});

describe("buildRequest (staat-mcp catalog/tool.py execute)", () => {
  const backend = { base_url: "https://svc.example/api", auth: "none", headers: { "X-Client": "staat-mcp" } };

  it("builds the call from the templates", () => {
    const spec = {
      method: "POST",
      path: "/orders/{order_id}/notes",
      query: { lang: "${args.lang}", fmt: "json" },
      body: { text: "${args.text}", tags: "${args.tags}", by: "agent ${args.who}" },
      headers: { "X-Order": "${args.order_id}" },
    };
    const request = buildRequest(spec, backend, { order_id: "ORD/1 x", text: "Call back", tags: ["vip"] });
    expect(request.method).toBe("POST");
    // One path segment; lang dropped.
    expect(request.url).toBe("https://svc.example/api/orders/ORD%2F1%20x/notes?fmt=json");
    expect(request.body).toEqual({ text: "Call back", tags: ["vip"], by: "agent " });
    expect(request.headers).toEqual([
      { name: "X-Client", value: "staat-mcp", from: "backend" },
      { name: "X-Order", value: "ORD/1 x", from: "tool" },
      { name: "Content-Type", value: "application/json", from: "client" },
    ]);
    expect(request.missing).toEqual([]);
  });

  it("names missing path arguments (the server refuses the call)", () => {
    const request = buildRequest({ method: "GET", path: "/orders/{order_id}" }, backend, {});
    expect(request.missing).toEqual(["order_id"]);
    expect(request.url).toBe("https://svc.example/api/orders/{order_id}");
    expect(buildRequest({ path: "/o/{id}" }, backend, { id: "" }).missing).toEqual(["id"]);
  });

  it("encodes path values like Python's quote(str(value), safe='')", () => {
    expect(quotePathValue("a b/c!*'()~._-")).toBe("a%20b%2Fc%21%2A%27%28%29~._-");
    expect(buildRequest({ path: "/x/{flag}/{n}" }, backend, { flag: true, n: 7 }).url).toBe("https://svc.example/api/x/True/7");
  });

  it("sends no body for a null body, and no query when everything is dropped", () => {
    const request = buildRequest({ method: "GET", path: "/x", query: { q: "${args.q}" }, body: null }, backend, {});
    expect(request.body).toBeUndefined();
    expect(request.query).toBeNull();
    expect(request.url).toBe("https://svc.example/api/x");
    expect(request.headers.some((h) => h.name === "Content-Type")).toBe(false);
  });

  it("writes query values as httpx does: lowercase booleans, repeated names for lists", () => {
    const request = buildRequest({ path: "/x", query: { lines: "${args.l}", tag: "${args.t}" } }, backend, { l: false, t: ["a", "b c"] });
    expect(request.url).toBe("https://svc.example/api/x?lines=false&tag=a&tag=b%20c");
  });

  it("shows the backend's auth, and the tool's header wins over the backend's", () => {
    const obo = { ...backend, auth: "obo", scopes: ["api://orders/.default"], headers: { Accept: "text/plain" } };
    const request = buildRequest({ path: "/x", headers: { accept: "application/json" } }, obo, {});
    expect(request.headers.map((h) => [h.name, h.from])).toEqual([["accept", "tool"], ["Authorization", "auth"]]);
    expect(request.headers[1].value).toContain("api://orders/.default");
  });

  it("works without a known backend (path only)", () => {
    expect(buildRequest({ path: "/a/{id}" }, undefined, { id: 1 }).url).toBe("/a/1");
  });

  it("lists path parameters", () => {
    expect(pathParams("/a/{x}/b/{y_2}")).toEqual(["x", "y_2"]);
  });
});

describe("buildRequest with context variables", () => {
  it("previews them as placeholders: only the MCP server knows the values", () => {
    const spec = { method: "POST", path: "/orders", body: { advisorGpn: "${context.user_gpn}", id: "${args.id}" } };
    const request = buildRequest(spec, undefined, { id: "A-1" }, contextPlaceholders(["user_gpn", "user_email"]));
    expect(request.body).toEqual({ advisorGpn: "<user_gpn>", id: "A-1" });
  });
});
