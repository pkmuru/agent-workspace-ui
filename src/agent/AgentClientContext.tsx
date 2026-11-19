import type { Client } from "@langchain/langgraph-sdk";
import { type ReactNode, createContext, useContext, useMemo, useRef } from "react";
import { useAuth } from "@/auth/AuthContext";
import { type AgentClientOptions, createAgentClient } from "./client";
import { EventLog } from "./eventLog";

interface AgentClientValue {
  client: Client;
  eventLog: EventLog;
}

const AgentClientContext = createContext<AgentClientValue | null>(null);

/** One SDK client (and inspector log) for the whole app, authenticated as the signed-in user. */
export function AgentClientProvider({
  children,
  fetch,
}: {
  children: ReactNode;
  fetch?: AgentClientOptions["fetch"];
}) {
  const { getAccessToken } = useAuth();
  // The token getter changes identity with auth state; read it through a ref so
  // the client (and every stream bound to it) is not recreated.
  const tokenRef = useRef(getAccessToken);
  tokenRef.current = getAccessToken;

  const value = useMemo(() => {
    const eventLog = new EventLog();
    const client = createAgentClient({ getAccessToken: () => tokenRef.current(), log: eventLog, fetch });
    return { client, eventLog };
  }, [fetch]);

  return <AgentClientContext.Provider value={value}>{children}</AgentClientContext.Provider>;
}

export function useAgentClient(): AgentClientValue {
  const value = useContext(AgentClientContext);
  if (!value) throw new Error("useAgentClient must be used inside AgentClientProvider");
  return value;
}
