import type { PublicClientApplication } from "@azure/msal-browser";
import { AuthProvider as SignInGate } from "@staat-app/auth/AuthProvider";
import { useSession } from "@staat-app/auth/SessionContext";
import { type ReactNode, useCallback, useMemo } from "react";
import { config } from "@/config";
import { AuthContext, type AuthContextValue } from "./AuthContext";
import { loginRequest } from "./msal";

/** The settings are fixed, so the request is too (the sign-in gate wants one that does not change). */
const LOGIN_REQUEST = loginRequest();

/**
 * Signs the user in (libs/auth: the redirect to Entra ID, "Try again", silent renewal) and gives
 * the app a token per service through useAuth().
 */
export function AuthProvider({ msal, children }: { msal: PublicClientApplication; children: ReactNode }) {
  return (
    <SignInGate msal={msal} loginRequest={LOGIN_REQUEST}>
      <ServiceTokens>{children}</ServiceTokens>
    </SignInGate>
  );
}

function ServiceTokens({ children }: { children: ReactNode }) {
  const { user, getToken, signOut } = useSession();
  const getAgentToken = useCallback(() => getToken(config.msal.agentScopes, true), [getToken]);
  // No redirect for our own API: a problem there must not take the user out of a working chat.
  // Projects and people search show the error instead.
  const getApiToken = useCallback(() => getToken(config.msal.apiScopes, false), [getToken]);
  // Nor for the MCP server: the catalog's Test panel explains a missing consent instead.
  const getMcpToken = useCallback(
    async () => (config.msal.mcpScopes.length > 0 ? getToken(config.msal.mcpScopes, false) : undefined),
    [getToken],
  );

  const value = useMemo<AuthContextValue>(
    () => ({ user, getAgentToken, getApiToken, getMcpToken, signOut }),
    [user, getAgentToken, getApiToken, getMcpToken, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
