import { apiConfig } from "./api.config";
import { authConfig } from "./auth.config";

const trimSlash = (url: string) => url.replace(/\/+$/, "");
const agentServerUrl = trimSlash(apiConfig.agentServerUrl);

/** Resolved settings from auth.config.ts and api.config.ts, with defaults applied. */
export const config = {
  agentServerUrl,
  apiBaseUrl: apiConfig.apiBaseUrl ? trimSlash(apiConfig.apiBaseUrl) : agentServerUrl,
  assistants: apiConfig.assistants,
  threadListLimit: apiConfig.threadListLimit,
  debugTools: apiConfig.debugTools,
  msal: {
    clientId: authConfig.clientId.trim(),
    tenantId: authConfig.tenantId.trim(),
    apiScopes: authConfig.apiScopes.map((s) => s.trim()).filter(Boolean),
    redirectUri: authConfig.redirectUri || `${window.location.origin}/redirect.html`,
  },
} as const;

/** Problems that make the app unusable. Shown instead of the app. */
export function configErrors(): string[] {
  const errors: string[] = [];
  if (!/^https?:\/\//.test(config.agentServerUrl)) errors.push("api.config.ts: agentServerUrl must be an http(s) URL.");
  if (!config.msal.clientId) errors.push("auth.config.ts: clientId is empty.");
  if (!config.msal.tenantId) errors.push("auth.config.ts: tenantId is empty.");
  if (config.msal.apiScopes.length === 0) errors.push("auth.config.ts: apiScopes is empty.");
  return errors;
}
