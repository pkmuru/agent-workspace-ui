/**
 * The Skills pages' place in the URL, so every list, editor, tab and revision can be shared and
 * survives a reload:
 *
 *   ?skills                                        the list
 *   ?skills&q=kyc&state=changed&sort=-updated      … filtered and sorted
 *   ?skills&state=deleted                          deleted skills, to restore one
 *   ?skills&tool=contacts_search                   skills that link this tool
 *   ?skills=agents                                 the Agent defaults tab
 *   ?skills&name=contacts                          the editor: Edit tab, SKILL.md open
 *   ?skills&name=contacts&file=references/api.md   … with that file open
 *   ?skills&name=contacts&refs=tools               … with the References drawer on Tools
 *   ?skills&name=contacts&tab=changes              draft vs published
 *   ?skills&name=contacts&tab=history&rev=2        revisions, version 2 selected
 */
import { REFERENCE_KINDS, type ReferenceKind } from "@/features/skills/spec/skillReferences";

export type SkillTab = "edit" | "changes" | "history";

/** Where the user is on the Skills pages. */
export interface SkillsRoute {
  /** "agents": the Agent defaults tab; the other fields are unused then. */
  view: "skills" | "agents";
  /** The skill in the editor; null for the list. */
  name: string | null;
  /** The supporting file open in the editor; null for SKILL.md. */
  file: string | null;
  /** The References drawer's tab (Edit tab only); null when it is closed. */
  refs: ReferenceKind | null;
  tab: SkillTab;
  revision: number | null;
  /** List filters. */
  q: string;
  /** A skill state, or "deleted" for the deleted skills. */
  state: string | null;
  /** Skills that link this tool. */
  tool: string | null;
  /** "name", "-name", "updated" or "-updated"; null is "name". */
  sort: string | null;
}

const TABS: SkillTab[] = ["edit", "changes", "history"];

/** The list, unfiltered. */
export function emptySkillsRoute(): SkillsRoute {
  return { view: "skills", name: null, file: null, refs: null, tab: "edit", revision: null, q: "", state: null, tool: null, sort: null };
}

/** The route a query string names, or null when it is not a Skills page. */
export function parseSkillsRoute(params: URLSearchParams): SkillsRoute | null {
  if (!params.has("skills")) return null;
  if (params.get("skills") === "agents") return { ...emptySkillsRoute(), view: "agents" };
  const tab = params.get("tab");
  const refs = params.get("refs");
  const rev = Number(params.get("rev"));
  return {
    ...emptySkillsRoute(),
    name: params.get("name") || null,
    file: params.get("file") || null,
    refs: REFERENCE_KINDS.includes(refs as ReferenceKind) ? (refs as ReferenceKind) : null,
    tab: TABS.includes(tab as SkillTab) ? (tab as SkillTab) : "edit",
    revision: Number.isInteger(rev) && rev > 0 ? rev : null,
    q: params.get("q") ?? "",
    state: params.get("state") || null,
    tool: params.get("tool") || null,
    sort: params.get("sort") || null,
  };
}

/** The query string (without "?") for a route; a bare "skills" rather than "skills=". */
export function writeSkillsRoute(route: SkillsRoute): string {
  if (route.view === "agents") return "skills=agents";
  const params = new URLSearchParams();
  const set = (key: string, value: string | null | undefined) => value && params.set(key, value);
  if (route.name) {
    set("name", route.name);
    if (route.tab === "edit") {
      set("file", route.file);
      set("refs", route.refs);
    } else set("tab", route.tab);
    if (route.tab === "history" && route.revision) params.set("rev", String(route.revision));
  } else {
    set("q", route.q.trim());
    set("state", route.state);
    set("tool", route.tool);
    set("sort", route.sort);
  }
  const rest = params.toString();
  return rest ? `skills&${rest}` : "skills";
}

/** Same skill: moving between its files and tabs is not leaving it. */
export function sameSkill(a: SkillsRoute | null, b: SkillsRoute | null): boolean {
  return !!a?.name && !!b && a.view === b.view && a.name === b.name;
}
