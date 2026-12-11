import type { PublicClientApplication } from "@azure/msal-browser";
import type { LoginRequest } from "@staat-app/auth/AuthProvider";
import { createMsal as createMsalClient } from "@staat-app/auth/msal";
import { config } from "@/config";
import { log } from "@/lib/log";

/**
 * Sign-in asks for the Agent Server's token and, in the same step, consent for our own API
 * and the MCP server, so their tokens can be fetched silently afterwards.
 */
export function loginRequest(): LoginRequest {
  const { agentScopes, apiScopes, mcpScopes } = config.msal;
  const extra = [...new Set([...apiScopes, ...mcpScopes])].filter((scope) => !agentScopes.includes(scope));
  return { scopes: agentScopes, extraScopesToConsent: extra };
}

/** Creates and initialises the MSAL client (libs/auth) with this app's registration. Call once, before rendering. */
export function createMsal(): Promise<PublicClientApplication> {
  const { clientId, tenantId, redirectUri } = config.msal;
  return createMsalClient({ clientId, tenantId, redirectUri, logger: log });
}
