/**
 * Where the MCP apps are served. Edit this file; a build also reads the MCP_APPS_ORIGIN environment
 * variable, which wins (set it per environment in the build that deploys).
 */
export const appsConfig = {
  /**
   * The origin the built pages and their assets are served from, without a trailing slash. Every
   * asset URL in a built page starts with it (the host shows the page's HTML from another origin),
   * and the MCP server allows it in each page's CSP (`_meta.ui.csp.resourceDomains`).
   */
  publicOrigin: "http://localhost:5174",
  /** Port of `vite` (dev) and `vite preview`. */
  port: 5174,
  /** A page's resource URI is this prefix and its folder name: ui://staat/hello. */
  uriPrefix: "ui://staat/",
} as const;
