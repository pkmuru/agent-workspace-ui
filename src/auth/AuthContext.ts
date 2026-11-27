import { createContext, useContext } from "react";

export interface AuthUser {
  name: string;
  username?: string;
  /** Entra object id (oid): our API records who changed what by this id. */
  id?: string;
}

export interface AuthContextValue {
  user: AuthUser;
  /** Bearer token for the Agent Server (acquired silently, renewed as needed). */
  getAgentToken: () => Promise<string>;
  /** Bearer token for our own API (people search, projects). A token is valid for one API only. */
  getApiToken: () => Promise<string>;
  /**
   * Bearer token for the MCP server (catalog tests); undefined when no mcpScopes are configured
   * (an MCP server without auth, locally).
   */
  getMcpToken: () => Promise<string | undefined>;
  signOut: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
  return value;
}
