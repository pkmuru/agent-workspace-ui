import { useCallback, useEffect, useRef, useState } from "react";
import { type CatalogRoute, parseCatalogRoute, writeCatalogRoute } from "@/catalog/catalogRoute";

/**
 * Where the user is, kept in the URL so reload and back/forward work:
 *   /                          agent chooser
 *   /?agent=<assistant id>     new chat with that agent
 *   /?agent=…&thread=<id>      an existing conversation
 *   /?project=<id>             a project's page
 *   /?agent=…&project=<id>     new chat in that project (kept after the thread is created)
 *   /?catalog=tools|backends…  the tool catalog (see catalog/catalogRoute.ts)
 *   /?skills                   the Skills page
 */
export interface Route {
  agentId: string | null;
  threadId: string | null;
  /** The project of a new chat, or the project page when there is no agent. */
  projectId: string | null;
  /** The tool catalog pages; the other fields are null then. */
  catalog: CatalogRoute | null;
  /** The Skills page; the other fields are null then. */
  skills: boolean;
  /** Changes whenever a different chat is opened; used as the chat view's key. */
  session: number;
}

export type Place = Omit<Route, "session">;

const nowhere: Place = { agentId: null, threadId: null, projectId: null, catalog: null, skills: false };

/** The place a query string names. */
export function readPlace(search: string): Place {
  const params = new URLSearchParams(search);
  const catalog = parseCatalogRoute(params);
  if (catalog) return { ...nowhere, catalog };
  if (params.has("skills")) return { ...nowhere, skills: true };
  return { ...nowhere, agentId: params.get("agent"), threadId: params.get("thread"), projectId: params.get("project") };
}

/** The query string for a place (without "?"); the inverse of readPlace. */
export function placeSearch(place: Place): string {
  // A bare "?skills" rather than "?skills=".
  if (!place.catalog && place.skills) return "skills";
  const params = new URLSearchParams();
  if (place.catalog) writeCatalogRoute(place.catalog, params);
  else {
    if (place.agentId) params.set("agent", place.agentId);
    if (place.agentId && place.threadId) params.set("thread", place.threadId);
    if (place.projectId) params.set("project", place.projectId);
  }
  return params.toString();
}

function read(session: number): Route {
  return { ...readPlace(window.location.search), session };
}

function write(place: Place, mode: "push" | "replace") {
  const url = new URL(window.location.href);
  url.search = placeSearch(place);
  if (url.href === window.location.href) return;
  if (mode === "push") window.history.pushState(null, "", url);
  else window.history.replaceState(null, "", url);
}

/**
 * Asked before the app goes elsewhere (a link, back/forward). False keeps the user where they
 * are; the catalog editor uses it to warn about unsaved changes. One at a time.
 */
export type LeaveGuard = (next: Place) => boolean;
let leaveGuard: LeaveGuard | null = null;

export function setLeaveGuard(guard: LeaveGuard | null): () => void {
  leaveGuard = guard;
  return () => {
    if (leaveGuard === guard) leaveGuard = null;
  };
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
  /**
   * A tool catalog page. "replace" changes the URL without a history entry and without asking
   * the leave guard (filters as they are typed, a new entry that was just saved).
   */
  openCatalog: (catalog: CatalogRoute, mode?: "push" | "replace") => void;
  /** The Skills page. */
  openSkills: () => void;
}

export function useRoute(): [Route, RouteActions] {
  const [route, setRoute] = useState<Route>(() => read(0));
  const current = useRef(window.location.href);

  useEffect(() => {
    const onPop = () => {
      const next = read(0);
      if (leaveGuard && !leaveGuard(next)) {
        // Stay: put the URL we left back.
        window.history.pushState(null, "", current.current);
        return;
      }
      current.current = window.location.href;
      setRoute((prev) => read(prev.session + 1));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const go = useCallback((place: Place, mode: "push" | "replace" = "push") => {
    if (mode === "push" && leaveGuard && !leaveGuard(place)) return;
    write(place, mode);
    current.current = window.location.href;
    setRoute((prev) => ({ ...place, session: prev.session + 1 }));
  }, []);

  const chat = (agentId: string | null, threadId: string | null, projectId: string | null): Place => ({ ...nowhere, agentId, threadId, projectId });

  const actions: RouteActions = {
    chooseAgent: useCallback(() => go(chat(null, null, null)), [go]),
    startChat: useCallback((agentId: string, projectId?: string | null) => go(chat(agentId, null, projectId ?? null)), [go]),
    openThread: useCallback((agentId: string, threadId: string) => go(chat(agentId, threadId, null)), [go]),
    openProject: useCallback((projectId: string) => go(chat(null, null, projectId)), [go]),
    threadCreated: useCallback((threadId: string) => {
      setRoute((prev) => {
        write({ ...prev, threadId }, "replace");
        current.current = window.location.href;
        return { ...prev, threadId };
      });
    }, []),
    openCatalog: useCallback((catalog: CatalogRoute, mode: "push" | "replace" = "push") => go({ ...nowhere, catalog }, mode), [go]),
    openSkills: useCallback(() => go({ ...nowhere, skills: true }), [go]),
  };

  return [route, actions];
}
