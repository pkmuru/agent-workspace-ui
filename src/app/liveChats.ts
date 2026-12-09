import { useCallback, useMemo, useState } from "react";
import type { Route } from "./useRoute";

/** A chat that is mounted: the open one, or one still answering in the background. */
export interface LiveChat {
  /** The route session it was opened in. It never changes, so it is the React key that keeps the chat's state. */
  session: number;
  agentId: string;
  /** null until the server creates the thread. */
  threadId: string | null;
  /** The Microsoft 365 agent the chat relays to, if any. */
  m365AgentId: string | null;
  /** A new chat's project: it is filed there once the server creates it. */
  projectId: string | null;
}

type ChatRoute = Pick<Route, "agentId" | "threadId" | "m365AgentId" | "projectId" | "session">;

/**
 * The chats to keep mounted: the one the route opens and every one still answering. The open
 * chat is the one with the route's thread (it may have been answering in the background), else
 * the one opened in this session (a new chat), else a new entry. `chats` is `prev` itself when
 * nothing changed.
 */
export function nextLiveChats(prev: readonly LiveChat[], route: ChatRoute, busy: ReadonlySet<number>): { chats: readonly LiveChat[]; active: LiveChat | null } {
  let active: LiveChat | null = null;
  if (route.agentId) {
    active = (route.threadId ? prev.find((c) => c.threadId === route.threadId) : undefined)
      ?? prev.find((c) => c.session === route.session)
      ?? { session: route.session, agentId: route.agentId, threadId: route.threadId, m365AgentId: route.m365AgentId, projectId: route.threadId ? null : route.projectId };
  }
  const kept = prev.filter((c) => c === active || busy.has(c.session));
  const chats = active && !kept.includes(active) ? [...kept, active] : kept;
  return { chats: chats.length === prev.length && chats.every((c, i) => c === prev[i]) ? prev : chats, active };
}

/**
 * Keeps an answering chat alive when the user opens another one or closes the chat window: it
 * stays mounted, hidden, until its run settles.
 */
export function useLiveChats(route: ChatRoute) {
  const [chats, setChats] = useState<readonly LiveChat[]>([]);
  const [busy, setBusy] = useState<ReadonlySet<number>>(() => new Set());

  const next = nextLiveChats(chats, route, busy);
  // Derived from the route: adjusted while rendering, so React renders again at once with the list.
  if (next.chats !== chats) setChats(next.chats);

  /** A chat says whether its agent is answering. */
  const setRunning = useCallback((session: number, running: boolean) => {
    setBusy((prev) => {
      if (prev.has(session) === running) return prev;
      const changed = new Set(prev);
      if (running) changed.add(session);
      else changed.delete(session);
      return changed;
    });
  }, []);

  /** The server created a new chat's thread. */
  const setThread = useCallback((session: number, threadId: string) => {
    setChats((prev) => prev.map((c) => (c.session === session ? { ...c, threadId } : c)));
  }, []);

  const busyThreadIds = useMemo(
    () => new Set(next.chats.flatMap((c) => (c.threadId && busy.has(c.session) ? [c.threadId] : []))),
    [next.chats, busy],
  );

  /** The chat was deleted: stop keeping it for its answer. */
  const forget = (threadId: string) => {
    const chat = next.chats.find((c) => c.threadId === threadId);
    if (chat) setRunning(chat.session, false);
  };

  return { chats: next.chats, active: next.active, busyThreadIds, setRunning, setThread, forget };
}
