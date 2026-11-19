import type { Assistant, Client } from "@langchain/langgraph-sdk";
import { useCallback, useEffect, useState } from "react";
import { toChatError } from "@/agent/useAgentChat";
import type { ChatError } from "@/agent/types";
import { config } from "@/config";
import { type AgentPresentation, agentPresentation, defaultAgentPresentation } from "@/config/agents.config";

/** An assistant from the Agent Server, ready to show in the UI. */
export interface AgentInfo extends AgentPresentation {
  id: string;
  graphId: string;
  name: string;
  description?: string;
  /** The assistant the server creates for each deployed graph (metadata.created_by = "system"). */
  isDefault: boolean;
  version?: number;
  updatedAt?: string;
}

export function toAgentInfo(assistant: Assistant): AgentInfo {
  const presentation =
    agentPresentation[assistant.assistant_id] ?? agentPresentation[assistant.graph_id] ?? defaultAgentPresentation;
  const description = (assistant as Assistant & { description?: string | null }).description;
  return {
    ...presentation,
    id: assistant.assistant_id,
    graphId: assistant.graph_id,
    name: assistant.name && assistant.name !== "LangGraph" ? assistant.name : assistant.graph_id,
    description: description || undefined,
    isDefault: assistant.metadata?.created_by === "system",
    version: assistant.version,
    updatedAt: assistant.updated_at,
  };
}

function allowed(agent: AgentInfo): boolean {
  const { include, exclude } = config.assistants;
  const keys = [agent.id, agent.graphId];
  if (exclude.some((k) => keys.includes(k))) return false;
  return include.length === 0 || include.some((k) => keys.includes(k));
}

export interface AssistantsState {
  agents: AgentInfo[] | undefined;
  loading: boolean;
  error?: ChatError;
  reload: () => void;
}

/** The assistants the signed-in user can chat with (POST /assistants/search). */
export function useAssistants(client: Client): AssistantsState {
  const [agents, setAgents] = useState<AgentInfo[]>();
  const [error, setError] = useState<ChatError>();
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(undefined);
    client.assistants
      .search({ limit: 100, signal: controller.signal })
      .then((list) => {
        const visible = list.map(toAgentInfo).filter(allowed);
        visible.sort((a, b) => a.name.localeCompare(b.name));
        setAgents(visible);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(toChatError(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [client, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return { agents, loading, error, reload };
}
