import { createContext, useContext } from "react";

export interface AuthUser {
  name: string;
  username?: string;
}

export interface AuthContextValue {
  mode: "msal" | "none";
  user: AuthUser;
  /** Bearer token for the agent API; undefined when auth is disabled. */
  getAccessToken: () => Promise<string | undefined>;
  signOut: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
  return value;
}
