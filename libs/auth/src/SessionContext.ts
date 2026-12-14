import { createContext, useContext } from "react";

export interface SessionUser {
  name: string;
  username?: string;
  /** Entra object id (oid). */
  id?: string;
}

/** The signed-in user, given by AuthProvider once sign-in has completed. */
export interface Session {
  user: SessionUser;
  /**
   * An access token for `scopes` (one API's scopes: a token is valid for one API only), fetched
   * silently and renewed as needed. When the user must act (consent, MFA, a fresh sign-in):
   * with `redirectIfNeeded` the page goes to Entra ID; without, the error is thrown, so the caller
   * can show it and keep the page working.
   */
  getToken: (scopes: string[], redirectIfNeeded: boolean) => Promise<string>;
  signOut: () => void;
}

export const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession must be used inside <AuthProvider>");
  return value;
}
