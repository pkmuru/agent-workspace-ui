/**
 * The My Agents page's place in the URL:
 *
 *   ?agents        every agent
 *   ?agents=ours   STAAT agents only
 *   ?agents=m365   Microsoft 365 agents only
 */

export type AgentSource = "all" | "ours" | "m365";

export interface AgentsRoute {
  source: AgentSource;
}

const SOURCES: AgentSource[] = ["all", "ours", "m365"];

export function emptyAgentsRoute(): AgentsRoute {
  return { source: "all" };
}

/** The route a query string names, or null when it is not the My Agents page. */
export function parseAgentsRoute(params: URLSearchParams): AgentsRoute | null {
  if (!params.has("agents")) return null;
  const source = params.get("agents") as AgentSource;
  return { source: SOURCES.includes(source) ? source : "all" };
}

/** The query string (without "?") for a route; a bare "agents" rather than "agents=all". */
export function writeAgentsRoute(route: AgentsRoute): string {
  return route.source === "all" ? "agents" : `agents=${route.source}`;
}
