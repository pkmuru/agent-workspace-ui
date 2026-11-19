import { apiConfig } from "./api.config";
import { authConfig } from "./auth.config";

export type { AuthMode } from "./auth.config";

const trimSlash = (url: string) => url.replace(/\/+$/, "");
const agentServerUrl = trimSlash(apiConfig.agentServerUrl);

/** Resolved settings from auth.config.ts and api.config.ts, with defaults applied. */
export const config = {
  agentServerUrl,
  apiBaseUrl: apiConfig.apiBaseUrl ? trimSlash(apiConfig.apiBaseUrl) : agentServerUrl,
  assistants: apiConfig.assistants,
  threadListLimit: apiConfig.threadListLimit,
  showEventInspector: apiConfig.showEventInspector,
  authMode: authConfig.mode,
  msal: {
    clientId: authConfig.msal.clientId.trim(),
    tenantId: authConfig.msal.tenantId.trim(),
    apiScopes: authConfig.msal.apiScopes.map((s) => s.trim()).filter(Boolean),
    redirectUri: authConfig.msal.redirectUri || `${window.location.origin}/redirect.html`,
    postLogoutRedirectUri: authConfig.msal.postLogoutRedirectUri || window.location.origin,
    cacheLocation: authConfig.msal.cacheLocation ?? "sessionStorage",
  },
} as const;

/** Problems that make the app unusable. Shown instead of the app. */
export function configErrors(): string[] {
  const errors: string[] = [];
  if (!/^https?:\/\//.test(config.agentServerUrl)) {
    errors.push("api.config.ts: agentServerUrl must be an http(s) URL.");
  }
  if (config.authMode === "msal") {
    if (!config.msal.clientId) errors.push("auth.config.ts: msal.clientId is empty.");
    if (!config.msal.tenantId) errors.push("auth.config.ts: msal.tenantId is empty.");
    if (config.msal.apiScopes.length === 0) errors.push("auth.config.ts: msal.apiScopes is empty.");
  }
  return errors;
}
