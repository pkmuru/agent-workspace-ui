/**
 * Sign-in settings. Edit this file; the app does not read environment variables.
 *
 * mode "none" is for the local reference server (server/, AUTH_MODE=none).
 * mode "msal" signs in with Microsoft Entra ID and sends the access token to the
 * agent server and our APIs on every request.
 */
export type AuthMode = "msal" | "none";

export interface MsalSettings {
  /** Application (client) id of the SPA app registration. */
  clientId: string;
  /** Directory (tenant) id. */
  tenantId: string;
  /** Delegated scopes of the agent API, e.g. "api://<api-client-id>/access_as_user". */
  apiScopes: string[];
  /**
   * Redirect URI registered on the SPA app registration (platform "Single-page
   * application"). Must point at the MSAL redirect bridge page. Leave empty for
   * `<current origin>/redirect.html`.
   */
  redirectUri?: string;
  /** Where to land after sign-out. Leave empty for the current origin. */
  postLogoutRedirectUri?: string;
  /** Token cache. sessionStorage signs out when the tab closes; localStorage survives restarts. */
  cacheLocation?: "sessionStorage" | "localStorage";
}

export interface AuthConfig {
  mode: AuthMode;
  msal: MsalSettings;
}

export const authConfig: AuthConfig = {
  mode: "none",
  msal: {
    clientId: "",
    tenantId: "",
    apiScopes: [],
    redirectUri: "",
    postLogoutRedirectUri: "",
    cacheLocation: "sessionStorage",
  },
};
