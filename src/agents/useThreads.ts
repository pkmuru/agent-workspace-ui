import type { Client, Thread } from "@langchain/langgraph-sdk";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { textOf } from "@/agent/transcript";
import { config } from "@/config";

export interface ThreadSummary {
  id: string;
  title: string;
  assistantId?: string;
  graphId?: string;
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
    status: thread.status,
    updatedAt: thread.updated_at,
  };
}

export interface ThreadsState {
  /** The newest threads plus every thread in a project, newest first. */
  threads: ThreadSummary[];
  error?: string;
  refresh: () => void;
  remove: (id: string) => Promise<void>;
}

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
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [error, setError] = useState<string>();
  const latest = useRef(0);
  const idsKey = [...projectThreadIds].sort().join(",");
  const ids = useMemo(() => (idsKey ? idsKey.split(",") : []), [idsKey]);

  const refresh = useCallback(() => {
    const request = ++latest.current;
    const newest = client.threads.search({ limit: config.threadListLimit + ids.length, sortBy: "updated_at", sortOrder: "desc" });
    const filed = ids.length > 0 ? client.threads.search({ ids, limit: ids.length }) : Promise.resolve([]);
    Promise.all([newest, filed])
      .then(([recent, inProjects]) => {
        if (request !== latest.current) return;
        const byId = new Map([...recent, ...inProjects].map((t) => [t.thread_id, toThreadSummary(t)]));
        setThreads([...byId.values()].sort(newestFirst));
        setError(undefined);
      })
      .catch((err: unknown) => {
        if (request === latest.current) setError(err instanceof Error ? err.message : String(err));
      });
  }, [client, ids]);

  useEffect(refresh, [refresh]);

  const remove = useCallback(
    async (id: string) => {
      setThreads((prev) => prev.filter((t) => t.id !== id));
      try {
        await client.threads.delete(id);
      } finally {
        refresh();
      }
    },
    [client, refresh],
  );

  return { threads, error, refresh, remove };
}
