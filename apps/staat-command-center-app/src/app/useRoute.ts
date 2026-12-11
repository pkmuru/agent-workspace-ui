import { useCallback, useEffect, useRef, useState } from "react";
import { type AgentsRoute, emptyAgentsRoute, parseAgentsRoute, writeAgentsRoute } from "@/features/agents/agentsRoute";
import { type CatalogRoute, parseCatalogRoute, writeCatalogRoute } from "@/features/catalog/catalogRoute";
import { emptyPromptsRoute, parsePromptsRoute, type PromptsRoute, writePromptsRoute } from "@/features/prompts/promptsRoute";
import { emptySkillsRoute, type SkillsRoute, parseSkillsRoute, writeSkillsRoute } from "@/features/skills/skillsRoute";
import { mayLeave } from "@/lib/leaveGuard";

/**
 * Where the user is, kept in the URL so reload and back/forward work. There are two halves: the
 * page, and the chat window that is open over it ("full") or docked beside it ("side").
 *   /                          Home: the agent chooser
 *   /?project=<id>             a project's page
 *   /?agents…                  My Agents (see features/agents/agentsRoute.ts)
 *   /?catalog=tools|backends…  the tool catalog (see features/catalog/catalogRoute.ts)
 *   /?skills…                  the Skills pages (see features/skills/skillsRoute.ts)
 *   /?prompts…                 the Agent prompts pages (see features/prompts/promptsRoute.ts)
 * and after any of them:
 *   agent=<assistant id>       a new chat with that agent
 *   agent=…&thread=<id>        an existing conversation
 *   agent=…&m365=<agent id>    a chat with that Microsoft 365 agent; `agent` is the assistant that relays to it
 *   chat=side                  the chat is docked beside the page; without it, it covers the page
 * So /?agent=…&thread=… is a chat over Home, and /?agent=…&project=<id> a new chat over that
 * project's page: a chat created while a project page is the page is filed in that project.
 */
export type ChatViewMode = "full" | "side";

export interface Route {
  /** The open chat; no agent, no chat window. */
  agentId: string | null;
  threadId: string | null;
  /** The Microsoft 365 agent the open chat relays to, if any. */
  m365AgentId: string | null;
  /** Where the chat window is; "full" when there is none. */
  chatView: ChatViewMode;
  /** The page is this project's page. */
  projectId: string | null;
  /** The page is My Agents. */
  agents: AgentsRoute | null;
  /** The page is the tool catalog. */
  catalog: CatalogRoute | null;
  /** The page is one of the Skills pages. */
  skills: SkillsRoute | null;
  /** The page is one of the Agent prompts pages. */
  prompts: PromptsRoute | null;
  /** Changes whenever a different chat is opened, and only then: a chat stays mounted across pages. */
  session: number;
}

export type Place = Omit<Route, "session">;
type Page = Pick<Place, "projectId" | "agents" | "catalog" | "skills" | "prompts">;

const noPage: Page = { projectId: null, agents: null, catalog: null, skills: null, prompts: null };
const nowhere: Place = { agentId: null, threadId: null, m365AgentId: null, chatView: "full", ...noPage };

/** The place a query string names. */
export function readPlace(search: string): Place {
  const params = new URLSearchParams(search);
  const agentId = params.get("agent");
  const chat: Place = {
    ...nowhere,
    agentId,
    threadId: agentId ? params.get("thread") : null,
    m365AgentId: agentId ? params.get("m365") : null,
    chatView: agentId && params.get("chat") === "side" ? "side" : "full",
  };
  const agents = parseAgentsRoute(params);
  if (agents) return { ...chat, agents };
  const catalog = parseCatalogRoute(params);
  if (catalog) return { ...chat, catalog };
  const skills = parseSkillsRoute(params);
  if (skills) return { ...chat, skills };
  const prompts = parsePromptsRoute(params);
  if (prompts) return { ...chat, prompts };
  return { ...chat, projectId: params.get("project") };
}

/** The query string for a place (without "?"); the inverse of readPlace. */
export function placeSearch(place: Place): string {
  const params = new URLSearchParams();
  if (place.agentId) {
    params.set("agent", place.agentId);
    if (place.threadId) params.set("thread", place.threadId);
    if (place.m365AgentId) params.set("m365", place.m365AgentId);
  }
  let page = "";
  if (place.agents) page = writeAgentsRoute(place.agents);
  else if (place.catalog) {
    const catalog = new URLSearchParams();
    writeCatalogRoute(place.catalog, catalog);
    page = catalog.toString();
  } else if (place.skills) page = writeSkillsRoute(place.skills);
  else if (place.prompts) page = writePromptsRoute(place.prompts);
  else if (place.projectId) params.set("project", place.projectId);
  if (place.agentId && place.chatView === "side") params.set("chat", "side");
  return [page, params.toString()].filter(Boolean).join("&");
}

/**
 * Go to a page. The chat stays open: it docks at the side when the user went there ("push"), and
 * stays where it is when the page only tidies its URL ("replace").
 */
export function withPage(place: Place, page: Partial<Page>, mode: "push" | "replace" = "push"): Place {
  return { ...place, ...noPage, ...page, chatView: place.agentId && mode === "push" ? "side" : place.chatView };
}

/** Open a chat. The page stays; the chat takes the side if one is docked there, else it covers the page. */
export function withChat(place: Place, agentId: string, threadId: string | null, m365AgentId: string | null = null): Place {
  return { ...place, agentId, threadId, m365AgentId, chatView: place.agentId ? place.chatView : "full" };
}

/** The route after going to a place: a different chat is a new session; `fresh` is a new chat with the same agent. */
export function nextRoute(prev: Route, place: Place, fresh = false): Route {
  const sameChat = prev.agentId === place.agentId && prev.threadId === place.threadId && prev.m365AgentId === place.m365AgentId;
  return { ...place, session: fresh || !sameChat ? prev.session + 1 : prev.session };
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

export interface RouteActions {
  /** Home, the agent chooser. An open chat docks at the side, as for every page below. */
  chooseAgent: () => void;
  /**
   * Start a new chat with an agent, optionally inside a project (the page becomes that project's),
   * or with a Microsoft 365 agent through the assistant that relays to it. Returns the new chat's
   * session, or null when the user chose to stay (unsaved changes).
   */
  startChat: (agentId: string, projectId?: string | null, m365AgentId?: string | null) => number | null;
  openThread: (agentId: string, threadId: string, m365AgentId?: string | null) => void;
  openProject: (projectId: string) => void;
  /** The server created the thread of the new chat opened in `session`; keeps the chat mounted. */
  threadCreated: (threadId: string, session: number) => void;
  /** Cover the page with the chat, or dock it beside the page. No history entry. */
  setChatView: (view: ChatViewMode) => void;
  /** Close the chat window; the page stays. */
  closeChat: () => void;
  /** The page is gone (its project was deleted): Home, without a history entry and without moving the chat. */
  closePage: () => void;
  /**
   * A tool catalog page. "replace" changes the URL without a history entry and without asking
   * the leave guard (filters as they are typed, a new entry that was just saved).
   */
  openCatalog: (catalog: CatalogRoute, mode?: "push" | "replace") => void;
  /** My Agents; "replace" as for openCatalog. */
  openAgents: (route?: AgentsRoute, mode?: "push" | "replace") => void;
  /** A Skills page; "replace" as for openCatalog (filters, a skill just created). */
  openSkills: (route?: SkillsRoute, mode?: "push" | "replace") => void;
  /** An Agent prompts page; "replace" as for openCatalog (a revision selected, a template just deleted). */
  openPrompts: (route?: PromptsRoute, mode?: "push" | "replace") => void;
}

export function useRoute(): [Route, RouteActions] {
  const [route, setRoute] = useState<Route>(() => read(0));
  const current = useRef(window.location.href);
  // The route as of the last change, for the actions: two in one event must see each other.
  const latest = useRef(route);

  const show = useCallback((place: Place, fresh = false) => {
    latest.current = nextRoute(latest.current, place, fresh);
    setRoute(latest.current);
  }, []);

  useEffect(() => {
    const onPop = () => {
      if (!mayLeave(window.location.search)) {
        // Stay: put the URL we left back.
        window.history.pushState(null, "", current.current);
        return;
      }
      current.current = window.location.href;
      show(readPlace(window.location.search));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [show]);

  /** Goes there, unless the user chose to stay; says whether it went. */
  const go = useCallback((place: Place, mode: "push" | "replace" = "push", fresh = false) => {
    if (mode === "push" && !mayLeave(placeSearch(place))) return false;
    write(place, mode);
    current.current = window.location.href;
    show(place, fresh);
    return true;
  }, [show]);

  const toPage = useCallback((page: Partial<Page>, mode: "push" | "replace" = "push") => go(withPage(latest.current, page, mode), mode), [go]);

  const actions: RouteActions = {
    chooseAgent: useCallback(() => toPage({}), [toPage]),
    startChat: useCallback((agentId: string, projectId?: string | null, m365AgentId?: string | null) => {
      const page = projectId ? { ...noPage, projectId } : {};
      const went = go({ ...latest.current, ...page, agentId, threadId: null, m365AgentId: m365AgentId ?? null, chatView: "full" }, "push", true);
      return went ? latest.current.session : null;
    }, [go]),
    openThread: useCallback(
      (agentId: string, threadId: string, m365AgentId?: string | null) => go(withChat(latest.current, agentId, threadId, m365AgentId ?? null)),
      [go],
    ),
    openProject: useCallback((projectId: string) => toPage({ projectId }), [toPage]),
    threadCreated: useCallback((threadId: string, session: number) => {
      const prev = latest.current;
      // The user may have opened another chat before the server answered.
      if (prev.session !== session || !prev.agentId || prev.threadId) return;
      latest.current = { ...prev, threadId };
      write(latest.current, "replace");
      current.current = window.location.href;
      setRoute(latest.current);
    }, []),
    setChatView: useCallback((chatView: ChatViewMode) => {
      if (latest.current.agentId && latest.current.chatView !== chatView) go({ ...latest.current, chatView }, "replace");
    }, [go]),
    closeChat: useCallback(() => go({ ...latest.current, agentId: null, threadId: null, m365AgentId: null, chatView: "full" }), [go]),
    closePage: useCallback(() => toPage({}, "replace"), [toPage]),
    openCatalog: useCallback((catalog: CatalogRoute, mode: "push" | "replace" = "push") => toPage({ catalog }, mode), [toPage]),
    openAgents: useCallback((agents: AgentsRoute = emptyAgentsRoute(), mode: "push" | "replace" = "push") => toPage({ agents }, mode), [toPage]),
    openSkills: useCallback((skills: SkillsRoute = emptySkillsRoute(), mode: "push" | "replace" = "push") => toPage({ skills }, mode), [toPage]),
    openPrompts: useCallback((prompts: PromptsRoute = emptyPromptsRoute(), mode: "push" | "replace" = "push") => toPage({ prompts }, mode), [toPage]),
  };

  return [route, actions];
}
