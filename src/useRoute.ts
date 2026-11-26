import { useCallback, useEffect, useState } from "react";

/**
 * Where the user is, kept in the URL so reload and back/forward work:
 *   /                          agent chooser
 *   /?agent=<assistant id>     new chat with that agent
 *   /?agent=…&thread=<id>      an existing conversation
 *   /?project=<id>             a project's page
 *   /?agent=…&project=<id>     new chat in that project (kept after the thread is created)
 */
export interface Route {
  agentId: string | null;
  threadId: string | null;
  /** The project of a new chat, or the project page when there is no agent. */
  projectId: string | null;
  /** Changes whenever a different chat is opened; used as the chat view's key. */
  session: number;
}

function read(session: number): Route {
  const params = new URLSearchParams(window.location.search);
  return { agentId: params.get("agent"), threadId: params.get("thread"), projectId: params.get("project"), session };
}

function write(agentId: string | null, threadId: string | null, projectId: string | null, mode: "push" | "replace") {
  const url = new URL(window.location.href);
  url.search = "";
  if (agentId) url.searchParams.set("agent", agentId);
  if (agentId && threadId) url.searchParams.set("thread", threadId);
  if (projectId) url.searchParams.set("project", projectId);
  if (mode === "push") window.history.pushState(null, "", url);
  else window.history.replaceState(null, "", url);
}

export interface RouteActions {
  /** Back to the agent chooser. */
  chooseAgent: () => void;
  /** Start a new chat with an agent, optionally inside a project. */
  startChat: (agentId: string, projectId?: string | null) => void;
  openThread: (agentId: string, threadId: string) => void;
  openProject: (projectId: string) => void;
  /** The server created the thread for the current new chat; keeps the chat mounted. */
  threadCreated: (threadId: string) => void;
}

export function useRoute(): [Route, RouteActions] {
  const [route, setRoute] = useState<Route>(() => read(0));

  useEffect(() => {
    const onPop = () => setRoute((prev) => read(prev.session + 1));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const go = useCallback((agentId: string | null, threadId: string | null, projectId: string | null) => {
    write(agentId, threadId, projectId, "push");
    setRoute((prev) => ({ agentId, threadId, projectId, session: prev.session + 1 }));
  }, []);

  const actions: RouteActions = {
    chooseAgent: useCallback(() => go(null, null, null), [go]),
    startChat: useCallback((agentId: string, projectId?: string | null) => go(agentId, null, projectId ?? null), [go]),
    openThread: useCallback((agentId: string, threadId: string) => go(agentId, threadId, null), [go]),
    openProject: useCallback((projectId: string) => go(null, null, projectId), [go]),
    threadCreated: useCallback((threadId: string) => {
      setRoute((prev) => {
        write(prev.agentId, threadId, prev.projectId, "replace");
        return { ...prev, threadId };
      });
    }, []),
  };

  return [route, actions];
}
