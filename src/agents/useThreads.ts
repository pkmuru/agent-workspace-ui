import type { Client, Thread } from "@langchain/langgraph-sdk";
import { useCallback, useEffect, useRef, useState } from "react";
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
  threads: ThreadSummary[];
  error?: string;
  refresh: () => void;
  remove: (id: string) => Promise<void>;
}

/**
 * The user's conversations, newest first (POST /threads/search). The server decides
 * which threads a user may see (see server/app/auth.py for owner filtering).
 */
export function useThreads(client: Client): ThreadsState {
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [error, setError] = useState<string>();
  const latest = useRef(0);

  const refresh = useCallback(() => {
    const request = ++latest.current;
    client.threads
      .search({ limit: config.threadListLimit, sortBy: "updated_at", sortOrder: "desc" })
      .then((list) => {
        if (request !== latest.current) return;
        setThreads(list.map(toThreadSummary));
        setError(undefined);
      })
      .catch((err: unknown) => {
        if (request === latest.current) setError(err instanceof Error ? err.message : String(err));
      });
  }, [client]);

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
