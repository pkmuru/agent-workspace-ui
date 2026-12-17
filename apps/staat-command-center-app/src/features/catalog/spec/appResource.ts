/*
 * How the MCP server (staat-mcp: catalog/apps.py) offers an app of the App catalog to hosts: as
 * the resource ui://staat/<name> with the MCP Apps mime type, whose HTML it fetches from the
 * app's html_url. The page's scripts, styles and fonts load from that URL's origin, so the
 * resource's content security policy allows it. A tool that names the app gets its URI in
 * `_meta.ui.resourceUri`.
 */

export const APP_URI_PREFIX = "ui://staat/";
export const APP_MIME_TYPE = "text/html;profile=mcp-app";
/** Where our chat shows the app at first, when not inline: staat-mcp's own key beside `ui`. */
export const APP_DISPLAY_META_KEY = "staat/display";
/** The tools the page may call, when it lists any: staat-mcp's own key beside `ui`. */
export const APP_TOOLS_META_KEY = "staat/tools";

export const appUri = (name: string) => `${APP_URI_PREFIX}${name}`;

/** An absolute http(s) URL, or null. */
export function httpUrl(value: unknown): URL | null {
  if (typeof value !== "string") return null;
  try {
    const parsed = new URL(value.trim());
    return ["http:", "https:"].includes(parsed.protocol) && parsed.hostname ? parsed : null;
  } catch {
    return null;
  }
}

/** The origin of a page URL; null when it is not an absolute http(s) URL. */
export const pageOrigin = (url: unknown) => httpUrl(url)?.origin ?? null;

/** The app as a host sees it in resources/list, with the `_meta` the MCP server sends on resources/read. */
export function appResource(spec: Record<string, unknown>): Record<string, unknown> {
  const name = String(spec.name ?? "");
  const origin = pageOrigin(spec.html_url);
  return {
    uri: appUri(name),
    name,
    title: String(spec.title ?? ""),
    ...(spec.description ? { description: String(spec.description) } : {}),
    mimeType: APP_MIME_TYPE,
    _meta: {
      ui: { csp: { resourceDomains: origin ? [origin] : [] } },
      ...(spec.display === "drawer" ? { [APP_DISPLAY_META_KEY]: "drawer" } : {}),
      ...(Array.isArray(spec.tools) && spec.tools.length > 0 ? { [APP_TOOLS_META_KEY]: spec.tools } : {}),
    },
  };
}
