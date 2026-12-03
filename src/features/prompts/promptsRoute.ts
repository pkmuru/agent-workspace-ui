/**
 * The Agent prompts pages' place in the URL, so every template, tab and revision can be shared
 * and survives a reload:
 *
 *   ?prompts                                   the agents and the template each one uses
 *   ?prompts&name=workspace                    that agent's template, to edit
 *   ?prompts&name=default                      the template of every agent without its own
 *   ?prompts&name=workspace&tab=changes        draft vs published
 *   ?prompts&name=workspace&tab=history&rev=2  revisions, version 2 selected
 */

export type PromptTab = "edit" | "changes" | "history";

/** Where the user is on the Agent prompts pages. */
export interface PromptsRoute {
  /** The template that is open (an agent's id, or "default"); null for the list. */
  name: string | null;
  tab: PromptTab;
  revision: number | null;
}

const TABS: PromptTab[] = ["edit", "changes", "history"];

/** The list. With a name, that template's editor. */
export function emptyPromptsRoute(): PromptsRoute {
  return { name: null, tab: "edit", revision: null };
}

/** The route a query string names, or null when it is not an Agent prompts page. */
export function parsePromptsRoute(params: URLSearchParams): PromptsRoute | null {
  if (!params.has("prompts")) return null;
  const name = params.get("name") || null;
  const tabParam = params.get("tab");
  const tab = name && TABS.includes(tabParam as PromptTab) ? (tabParam as PromptTab) : "edit";
  const rev = Number(params.get("rev"));
  return { name, tab, revision: tab === "history" && Number.isInteger(rev) && rev > 0 ? rev : null };
}

/** The query string (without "?") for a route; a bare "prompts" rather than "prompts=". */
export function writePromptsRoute(route: PromptsRoute): string {
  const params = new URLSearchParams();
  if (route.name) {
    params.set("name", route.name);
    if (route.tab !== "edit") params.set("tab", route.tab);
    if (route.tab === "history" && route.revision) params.set("rev", String(route.revision));
  }
  const rest = params.toString();
  return rest ? `prompts&${rest}` : "prompts";
}

/** Same template: moving between its tabs is not leaving it. */
export function samePrompt(a: PromptsRoute | null, b: PromptsRoute | null): boolean {
  return !!a?.name && !!b && a.name === b.name;
}
