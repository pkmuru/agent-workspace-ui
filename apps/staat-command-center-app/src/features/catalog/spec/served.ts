/*
 * GET /api/catalog/published is what the MCP server gets. It leaves out what it cannot serve: a
 * disabled backend, tool or app, a tool whose backend is unpublished or disabled, a tool without a
 * backend whose app is unpublished or disabled, and a record whose published spec no longer fits
 * the spec model. So a published entry is not always there;
 * this says why, where the catalog shows it.
 */
import { type CatalogEntry, type CatalogKind, type McpHealth, opensAppOnly, type PublishedCatalog } from "./catalogSchema";

export interface NotServed {
  message: string;
  /** The backend to look at, when it is the reason. */
  backend?: string;
}

const toolName = (spec: Record<string, unknown>) => `${String(spec.group ?? "")}_${String(spec.name ?? "")}`;

/** Why a published entry is missing from /published; null when it is there (or not published at all). */
export function notServedReason(
  kind: CatalogKind,
  name: string,
  ctx: { tools: readonly CatalogEntry[]; backends: readonly CatalogEntry[]; apps?: readonly CatalogEntry[]; published: PublishedCatalog },
): NotServed | null {
  const list = kind === "tools" ? ctx.tools : kind === "apps" ? (ctx.apps ?? []) : ctx.backends;
  const spec = list.find((e) => e.name === name)?.published;
  if (!spec) return null;

  if (kind === "apps") {
    if (ctx.published.apps.some((a) => a.name === name)) return null;
    if (spec.enabled === false) return { message: `The app ${name} is turned off (Enabled), so the MCP server does not offer its page; the tools that name it are served without it.` };
    return { message: `The API leaves the app ${name} out: its published spec is no longer valid (the API's log says why). Publish it again.` };
  }

  if (kind === "backends") {
    if (ctx.published.backends.some((b) => b.name === name)) return null;
    if (spec.enabled === false) return { message: `The backend ${name} is turned off (Enabled), so the MCP server does not use it, nor any tool that calls it.` };
    return { message: `The API leaves the backend ${name} out: its published spec is no longer valid (the API's log says why). Publish it again.` };
  }

  if (ctx.published.tools.some((t) => toolName(t) === name)) return null;
  if (spec.enabled === false) return { message: `${name} is turned off (Offered to agents), so the MCP server does not list it.` };
  if (opensAppOnly(spec)) {
    // It calls nothing and only opens its app, so it is served only with its app.
    const appName = String(spec.app ?? "");
    const app = ctx.apps?.find((a) => a.name === appName);
    if (ctx.apps && !app) return { message: `Its app ${appName} does not exist, so the MCP server cannot serve ${name}.` };
    if (app && !app.published) return { message: `Its app ${appName} is not published, so the MCP server cannot serve ${name}.` };
    if (app?.published?.enabled === false) return { message: `Its app ${appName} is turned off, so the MCP server does not serve ${name}.` };
    if (!ctx.published.apps.some((a) => a.name === appName)) return { message: `Its app ${appName} is left out by the API (its published spec is no longer valid), and ${name} with it.` };
    return { message: `The API leaves ${name} out: its published spec is no longer valid (the API's log says why). Publish it again.` };
  }
  const backendName = String(spec.backend ?? "");
  const backend = ctx.backends.find((b) => b.name === backendName);
  if (!backend) return { message: `Its backend ${backendName} does not exist, so the MCP server cannot serve ${name}.`, backend: backendName };
  if (!backend.published) return { message: `Its backend ${backendName} is not published, so the MCP server cannot serve ${name}.`, backend: backendName };
  if (backend.published.enabled === false) return { message: `Its backend ${backendName} is turned off, so the MCP server does not serve ${name}.`, backend: backendName };
  if (!ctx.published.backends.some((b) => b.name === backendName)) {
    return { message: `Its backend ${backendName} is left out by the API (its published spec is no longer valid), and ${name} with it.`, backend: backendName };
  }
  return { message: `The API leaves ${name} out: its published spec is no longer valid (the API's log says why). Publish it again.` };
}

/** Every published tool that /published leaves out, with the reason. */
export function unservedTools(ctx: { tools: readonly CatalogEntry[]; backends: readonly CatalogEntry[]; apps?: readonly CatalogEntry[]; published: PublishedCatalog }) {
  return ctx.tools
    .filter((t) => t.published)
    .map((t) => ({ name: t.name, reason: notServedReason("tools", t.name, ctx) }))
    .filter((t): t is { name: string; reason: NotServed } => t.reason !== null);
}

/** What one /health answer means for the version we wait for. */
export function compareHealth(target: string, health: McpHealth): "live" | "behind" | "no-catalog" {
  if (!health.catalog) return "no-catalog";
  return health.catalog.version === target ? "live" : "behind";
}
