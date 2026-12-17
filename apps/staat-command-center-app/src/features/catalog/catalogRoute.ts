import type { CatalogKind } from "@/features/catalog/spec/catalogSchema";
import { type Section, sectionsOf } from "@/features/catalog/spec/fields";

/**
 * The catalog's place in the URL, so every list, editor, tab and test can be shared and
 * survives a reload:
 *
 *   ?catalog=tools                                   the tools list (also: backends; apps is the App catalog)
 *   ?catalog=tools&q=orders&state=changed&backend=x  … filtered
 *   ?catalog=tools&preview=orders_get[&panel=test]   … with that tool in the preview drawer
 *   ?catalog=tools&new=1                             choose a starter
 *   ?catalog=tools&new=rest-get                      a new tool from that starter (not saved yet)
 *   ?catalog=tools&new=copy&from=orders_get          a new tool, copied
 *   ?catalog=tools&new=openapi[&from=orders]         import one endpoint of an OpenAPI spec (from: the backend)
 *   ?catalog=tools&new=open-app&from=contacts        a new tool without a backend that opens that app
 *   ?catalog=tools&name=orders_get                   the editor (tab edit, section basics)
 *   …&section=call                                   a section of the form
 *   …&panel=test                                     with the test panel in focus (a tool's, or an app's)
 *   …&tab=changes | &tab=history[&rev=3]             draft vs published; revisions
 */
export type EditorTab = "edit" | "changes" | "history";

export interface CatalogRoute {
  kind: CatalogKind;
  /** The entry in the editor; null for the list or a new entry. */
  name: string | null;
  /** "1": the starter chooser; "openapi": the OpenAPI import; a starter id, or "copy" (with `from`): a new entry. */
  newFrom: string | null;
  from: string | null;
  tab: EditorTab;
  section: Section | null;
  /** The test panel was asked for (from the list's Test action), in the editor or the preview. */
  test: boolean;
  /** The entry in the list's preview drawer; null when it is closed. */
  preview: string | null;
  revision: number | null;
  /** List filters. */
  q: string;
  state: string | null;
  backend: string | null;
  group: string | null;
  sort: string | null;
}

const TABS: EditorTab[] = ["edit", "changes", "history"];

export function emptyCatalogRoute(kind: CatalogKind): CatalogRoute {
  return { kind, name: null, newFrom: null, from: null, tab: "edit", section: null, test: false, preview: null, revision: null, q: "", state: null, backend: null, group: null, sort: null };
}

export function parseCatalogRoute(params: URLSearchParams): CatalogRoute | null {
  const kind = params.get("catalog");
  if (kind !== "tools" && kind !== "backends" && kind !== "apps") return null;
  const sections: readonly string[] = sectionsOf(kind);
  const tab = params.get("tab");
  const section = params.get("section");
  const rev = Number(params.get("rev"));
  return {
    ...emptyCatalogRoute(kind),
    name: params.get("name"),
    newFrom: params.get("new"),
    from: params.get("from"),
    tab: TABS.includes(tab as EditorTab) ? (tab as EditorTab) : "edit",
    section: section && sections.includes(section) ? (section as Section) : null,
    test: params.get("panel") === "test",
    preview: params.get("preview"),
    revision: Number.isInteger(rev) && rev > 0 ? rev : null,
    q: params.get("q") ?? "",
    state: params.get("state"),
    backend: params.get("backend"),
    group: params.get("group"),
    sort: params.get("sort"),
  };
}

export function writeCatalogRoute(route: CatalogRoute, params: URLSearchParams): void {
  params.set("catalog", route.kind);
  const set = (key: string, value: string | null | undefined) => value && params.set(key, value);
  if (route.name) {
    set("name", route.name);
  } else if (route.newFrom) {
    set("new", route.newFrom);
    set("from", route.from);
  } else {
    set("q", route.q.trim());
    set("state", route.state);
    set("backend", route.backend);
    set("group", route.group);
    set("sort", route.sort);
    set("preview", route.preview);
    if (route.preview && route.test) params.set("panel", "test");
    return;
  }
  if (route.tab !== "edit") set("tab", route.tab);
  else set("section", route.section);
  if (route.tab === "edit" && route.test) params.set("panel", "test");
  if (route.tab === "history" && route.revision) params.set("rev", String(route.revision));
}

/** Same entry (or same new entry): moving between its tabs and sections is not leaving it. */
export function sameEntry(a: CatalogRoute | null, b: CatalogRoute | null): boolean {
  if (!a || !b || a.kind !== b.kind) return false;
  if (a.name || b.name) return a.name === b.name;
  return !!a.newFrom && a.newFrom === b.newFrom && a.from === b.from;
}
