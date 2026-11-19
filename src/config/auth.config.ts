/**
 * Microsoft Entra ID sign-in (MSAL). Edit this file; the app does not read environment variables.
 * Until clientId, tenantId and apiScopes are filled in, the app shows a configuration error.
 */
export const authConfig = {
  /** Application (client) id of the SPA app registration. */
  clientId: "",
  /** Directory (tenant) id. */
  tenantId: "",
  /** Delegated scopes of the agent API, e.g. "api://<api-client-id>/access_as_user". */
  apiScopes: [] as string[],
  /**
   * Must be registered on the app registration (platform "Single-page application").
   * Empty = `<current origin>/redirect.html`, the MSAL redirect bridge page.
   */
  redirectUri: "",
};
