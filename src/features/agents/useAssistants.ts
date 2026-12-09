import type { Assistant, Client } from "@langchain/langgraph-sdk";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { config } from "@/config";
import { type AgentPresentation, agentPresentation, defaultAgentPresentation } from "@/config/agents.config";
import type { ChatError } from "@/lib/agent-server/agentTypes";
import { toChatError } from "@/lib/agent-server/errors";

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
    // Every agent gets the "/" menu's Skills tab; its catalogue id defaults to the graph id.
    skillsAgentId: presentation.skillsAgentId ?? assistant.graph_id,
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

/** The assistant with this id, else the default one of the graph with this id. */
export function findAssistant(all: readonly AgentInfo[], key: string): AgentInfo | undefined {
  return all.find((a) => a.id === key) ?? all.find((a) => a.graphId === key && a.isDefault);
}

export interface AssistantsState {
  /** The ones to offer (config.assistants include/exclude). */
  agents: AgentInfo[] | undefined;
  /**
   * The assistant that relays chats to Microsoft 365 agents (config.m365Agents.relayAssistant),
   * found whatever include/exclude say: excluding it hides it from the agent choosers only.
   */
  relay?: AgentInfo;
  loading: boolean;
  error?: ChatError;
  reload: () => void;
}

const byName = (a: AgentInfo, b: AgentInfo) => a.name.localeCompare(b.name);

/** The assistants the signed-in user can chat with (POST /assistants/search). */
export function useAssistants(client: Client): AssistantsState {
  const query = useQuery({
    queryKey: ["assistants"],
    queryFn: async ({ signal }) => {
      const list = await client.assistants.search({ limit: 100, signal });
      return list.map(toAgentInfo).sort(byName);
    },
    // The SDK client already retries once.
    retry: false,
  });
  const agents = useMemo(() => query.data?.filter(allowed), [query.data]);
  const relayKey = config.m365Agents.relayAssistant;
  const relay = useMemo(() => (query.data && relayKey ? findAssistant(query.data, relayKey) : undefined), [query.data, relayKey]);
  const error = useMemo(() => (query.error ? toChatError(query.error) : undefined), [query.error]);
  return { agents, relay, loading: query.isPending, error, reload: query.refetch };
}
