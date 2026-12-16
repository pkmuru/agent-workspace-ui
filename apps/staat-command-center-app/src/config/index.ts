import { apiConfig } from "./api.config";
import { authConfig } from "./auth.config";

const trimSlash = (url: string) => url.replace(/\/+$/, "");
const agentServerUrl = trimSlash(apiConfig.agentServerUrl);
const scopes = (list: string[]) => list.map((s) => s.trim()).filter(Boolean);
const agentScopes = scopes(authConfig.agentScopes);
const apiScopes = scopes(authConfig.apiScopes);
const mcpScopes = scopes(authConfig.mcpScopes);

/** Resolved settings from auth.config.ts and api.config.ts, with defaults applied. */
export const config = {
  agentServerUrl,
  apiBaseUrl: trimSlash(apiConfig.apiBaseUrl),
  mcpServerUrl: trimSlash(apiConfig.mcpServerUrl.trim()),
  mcpServerKey: apiConfig.mcpServerKey.trim(),
  catalog: apiConfig.catalog,
  assistants: apiConfig.assistants,
  m365Agents: { enabled: apiConfig.m365Agents.enabled, relayAssistant: apiConfig.m365Agents.relayAssistant.trim() },
  threadListLimit: apiConfig.threadListLimit,
  debugTools: apiConfig.debugTools,
  msal: {
    clientId: authConfig.clientId.trim(),
    tenantId: authConfig.tenantId.trim(),
    /** For the Agent Server. */
    agentScopes,
    /** For our own API; the agent's when it has none of its own. */
    apiScopes: apiScopes.length > 0 ? apiScopes : agentScopes,
    /** For the MCP server (catalog tests); none = no token. */
    mcpScopes,
    redirectUri: authConfig.redirectUri || `${window.location.origin}/redirect.html`,
  },
} as const;

/** Problems that make the app unusable. Shown instead of the app. */
export function configErrors(): string[] {
  const errors: string[] = [];
  if (!/^https?:\/\//.test(config.agentServerUrl)) errors.push("api.config.ts: agentServerUrl must be an http(s) URL.");
  if (!/^https?:\/\//.test(config.apiBaseUrl)) errors.push("api.config.ts: apiBaseUrl must be an http(s) URL.");
  if (config.mcpServerUrl && !/^https?:\/\//.test(config.mcpServerUrl)) errors.push("api.config.ts: mcpServerUrl must be an http(s) URL or empty.");
  if (!config.msal.clientId) errors.push("auth.config.ts: clientId is empty.");
  if (!config.msal.tenantId) errors.push("auth.config.ts: tenantId is empty.");
  if (config.msal.agentScopes.length === 0) errors.push("auth.config.ts: agentScopes is empty.");
  return errors;
}
