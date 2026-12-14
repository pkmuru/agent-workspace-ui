/**
 * Microsoft Entra ID sign-in (MSAL). Edit this file; the app does not read environment variables.
 * Until clientId, tenantId and agentScopes are filled in, the app shows a configuration error.
 */
export const authConfig = {
  /** Application (client) id of the SPA app registration. */
  clientId: "",
  /** Directory (tenant) id. */
  tenantId: "",
  /** Delegated scopes of the Agent Server's API, e.g. "api://<agent-api-client-id>/access_as_user". */
  agentScopes: [] as string[],
  /**
   * Delegated scopes of our own API (agent-workspace-api), e.g. "api://<our-api-client-id>/access_as_user".
   * An access token is issued for one API only, so each service gets its own token.
   * Leave empty only if our API accepts the Agent Server's token (same audience).
   */
  apiScopes: [] as string[],
  /**
   * Delegated scope of the MCP server (staat-mcp), e.g. "api://<mcp-client-id>/access_as_user".
   * Used by the tool catalog's Test panel (POST /catalog/test runs the tool as you).
   * Empty = no token is sent, which only works with an MCP server whose auth is off (local).
   */
  mcpScopes: [] as string[],
  /**
   * Must be registered on the app registration (platform "Single-page application").
   * Empty = `<current origin>/redirect.html`, the MSAL redirect bridge page.
   */
  redirectUri: "",
};
