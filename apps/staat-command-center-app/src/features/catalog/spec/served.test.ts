import { describe, expect, it } from "vitest";
import type { CatalogEntry } from "./catalogSchema";
import { compareHealth, notServedReason, unservedTools } from "./served";

const entry = (name: string, published: Record<string, unknown> | null): CatalogEntry => ({
  name,
  draft: published ?? { name },
  published,
  state: published ? "published" : "draft",
  updatedBy: "u",
  updatedByName: "",
  updatedAt: "2026-11-27T10:00:00Z",
  publishedBy: published ? "u" : null,
  publishedByName: published ? "" : null,
  publishedAt: published ? "2026-11-27T10:00:00Z" : null,
  agentDescription: null,
});
const tool = (group: string, name: string, backend: string, enabled = true) => ({ group, name, backend, enabled });

describe("why a published entry is not served", () => {
  const orders = { name: "orders", enabled: true };
  const tools = [
    entry("orders_get", tool("orders", "get", "orders")),
    entry("orders_off", tool("orders", "off", "orders", false)),
    entry("reports_get", tool("reports", "get", "reports")),
    entry("drafts_get", tool("drafts", "get", "drafty")),
    entry("gone_get", tool("gone", "get", "gone")),
    entry("never_get", null),
  ];
  const backends = [entry("orders", orders), entry("reports", { name: "reports", enabled: false }), entry("drafty", null)];
  const published = { version: "v1", backends: [orders], tools: [tool("orders", "get", "orders")], apps: [] };
  const ctx = { tools, backends, published };

  it("is nothing when it is served, or not published at all", () => {
    expect(notServedReason("tools", "orders_get", ctx)).toBeNull();
    expect(notServedReason("tools", "never_get", ctx)).toBeNull();
    expect(notServedReason("backends", "orders", ctx)).toBeNull();
  });

  it("names the reason the API leaves a tool out", () => {
    expect(notServedReason("tools", "orders_off", ctx)?.message).toMatch(/turned off/);
    expect(notServedReason("tools", "reports_get", ctx)).toEqual({ message: expect.stringMatching(/backend reports is turned off/), backend: "reports" });
    expect(notServedReason("tools", "drafts_get", ctx)).toEqual({ message: expect.stringMatching(/backend drafty is not published/), backend: "drafty" });
    expect(notServedReason("tools", "gone_get", ctx)?.message).toMatch(/backend gone does not exist/);
  });

  it("names the reason for a backend", () => {
    expect(notServedReason("backends", "reports", ctx)?.message).toMatch(/turned off/);
  });

  it("lists every published tool that is not served", () => {
    expect(unservedTools(ctx).map((t) => t.name)).toEqual(["orders_off", "reports_get", "drafts_get", "gone_get"]);
  });

  it("names the app as the reason for a tool without a backend", () => {
    const opens = (name: string, app: string) => entry(`show_${name}`, { group: "show", name, app, enabled: true });
    const hello = { name: "hello", enabled: true };
    const apps = [entry("hello", hello), entry("off", { name: "off", enabled: false }), entry("drafty", null)];
    const withApps = {
      tools: [opens("hello", "hello"), opens("off", "off"), opens("drafty", "drafty"), opens("gone", "gone")],
      backends,
      apps,
      published: { ...published, tools: [{ group: "show", name: "hello", app: "hello" }], apps: [hello] },
    };
    expect(notServedReason("tools", "show_hello", withApps)).toBeNull();
    expect(notServedReason("tools", "show_off", withApps)?.message).toBe("Its app off is turned off, so the MCP server does not serve show_off.");
    expect(notServedReason("tools", "show_drafty", withApps)?.message).toBe("Its app drafty is not published, so the MCP server cannot serve show_drafty.");
    expect(notServedReason("tools", "show_gone", withApps)?.message).toBe("Its app gone does not exist, so the MCP server cannot serve show_gone.");
  });

  it("names the reason for an app", () => {
    const hello = { name: "hello", enabled: true };
    const apps = [entry("hello", hello), entry("off", { name: "off", enabled: false }), entry("broken", { name: "broken", enabled: true })];
    const withApps = { ...ctx, apps, published: { ...published, apps: [hello] } };
    expect(notServedReason("apps", "hello", withApps)).toBeNull();
    expect(notServedReason("apps", "off", withApps)?.message).toMatch(/turned off .* served without it/);
    expect(notServedReason("apps", "broken", withApps)?.message).toMatch(/no longer valid/);
  });
});

describe("compareHealth", () => {
  it("is live when the MCP server serves the published version", () => {
    expect(compareHealth("v2", { status: "ok", catalog: { state: "ok", version: "v2", tools: 1, checked_at: null } })).toBe("live");
    expect(compareHealth("v2", { status: "ok", catalog: { state: "ok", version: "v1", tools: 1, checked_at: null } })).toBe("behind");
    expect(compareHealth("v2", { status: "ok" })).toBe("no-catalog");
  });
});
