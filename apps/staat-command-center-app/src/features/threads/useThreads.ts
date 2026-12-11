import type { Client, Thread } from "@langchain/langgraph-sdk";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { config } from "@/config";
import { textOf } from "@/lib/agent-server/messages";

export interface ThreadSummary {
  id: string;
  title: string;
  assistantId?: string;
  graphId?: string;
  /** A chat with a Microsoft 365 agent: that agent (its assistant relays to it). */
  m365AgentId?: string;
  m365AgentName?: string;
  /** "interrupted" means the agent is waiting for the user. */
  status: string;
  updatedAt: string;
}

function str(value: unknown): string | undefined {
  return typeof value === "string" && value ? value : undefined;
}

export function toThreadSummary(thread: Thread): ThreadSummary {
  const metadata = thread.metadata ?? {};
  const values = thread.values as { messages?: { type?: string; content?: unknown }[] } | null | undefined;
  const firstHuman = values?.messages?.find((m) => m.type === "human");
  return {
    id: thread.thread_id,
    title: str(metadata.title) ?? (firstHuman ? textOf(firstHuman.content).slice(0, 80) : "") ?? "",
    assistantId: str(metadata.assistant_id),
    graphId: str(metadata.graph_id),
    m365AgentId: str(metadata.m365_agent_id),
    m365AgentName: str(metadata.m365_agent_name),
    status: thread.status,
    updatedAt: thread.updated_at,
  };
}

export interface ThreadsState {
  /** The newest threads plus every thread in a project, newest first. */
  threads: ThreadSummary[];
  error?: string;
  /** Reloads the list (e.g. after a run, which may have created or renamed a thread). */
  refresh: () => void;
  remove: (id: string) => void;
}

const THREADS = ["threads"];
const NONE: ThreadSummary[] = [];
const newestFirst = (a: ThreadSummary, b: ThreadSummary) => b.updatedAt.localeCompare(a.updatedAt);

/**
 * The user's conversations, newest first (POST /threads/search). The server decides
 * which threads a user may see (owner filtering; see agent-workspace-agents: app/auth.py).
 *
 * `projectThreadIds` are the chats filed in projects: they are fetched by id, since they
 * may be older than the newest page, and that page is made longer by as many so that
 * Recent (the chats in no project) still gets `threadListLimit` of them.
 */
export function useThreads(client: Client, projectThreadIds: readonly string[] = []): ThreadsState {
  const queryClient = useQueryClient();
  const ids = [...projectThreadIds].sort();

  const query = useQuery({
    queryKey: [...THREADS, ids],
    queryFn: async ({ signal }) => {
      const [recent, inProjects] = await Promise.all([
        client.threads.search({ limit: config.threadListLimit + ids.length, sortBy: "updated_at", sortOrder: "desc", signal }),
        ids.length > 0 ? client.threads.search({ ids, limit: ids.length, signal }) : [],
      ]);
      const byId = new Map([...recent, ...inProjects].map((t) => [t.thread_id, toThreadSummary(t)]));
      return [...byId.values()].sort(newestFirst);
    },
    // Keep showing the list while it reloads for a new set of project chats.
    placeholderData: keepPreviousData,
    // The SDK client already retries once.
    retry: false,
  });

  const refresh = useCallback(() => void queryClient.invalidateQueries({ queryKey: THREADS }), [queryClient]);

  const { mutate: remove } = useMutation({
    mutationFn: (id: string) => client.threads.delete(id),
    // Gone from the list at once; the reload afterwards shows the server's view.
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: THREADS });
      queryClient.setQueriesData<ThreadSummary[]>({ queryKey: THREADS }, (prev) => prev?.filter((t) => t.id !== id));
    },
    onSettled: refresh,
  });

  return { threads: query.data ?? NONE, error: query.error?.message, refresh, remove };
}
