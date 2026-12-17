import type { CatalogKind } from "./catalogSchema";

/** The editor's sections, in order. Each has its own URL (`&section=`). */
export const TOOL_SECTIONS = ["basics", "arguments", "call", "response", "json"] as const;
export type ToolSection = (typeof TOOL_SECTIONS)[number];
export const BACKEND_SECTIONS = ["basics", "auth", "advanced", "json"] as const;
export type BackendSection = (typeof BACKEND_SECTIONS)[number];
export const APP_SECTIONS = ["basics", "json"] as const;
export type Section = ToolSection | BackendSection;

/** The editor's sections for an entry of that kind. */
export function sectionsOf(kind: CatalogKind): readonly Section[] {
  return kind === "tools" ? TOOL_SECTIONS : kind === "apps" ? APP_SECTIONS : BACKEND_SECTIONS;
}

export const SECTION_LABELS: Record<Section, string> = {
  basics: "Basics",
  arguments: "Arguments",
  call: "Call",
  response: "Response",
  auth: "Sign-in",
  advanced: "Advanced",
  json: "JSON",
};

const TOOL_FIELD_SECTION: Record<string, ToolSection> = {
  name: "basics",
  group: "basics",
  description: "basics",
  use_when: "basics",
  not_for: "basics",
  prerequisites: "basics",
  output: "basics",
  action_type: "basics",
  sensitivity: "basics",
  backend: "basics",
  enabled: "basics",
  annotations: "basics",
  input_schema: "arguments",
  method: "call",
  path: "call",
  mode: "call",
  sse: "call",
  query: "call",
  body: "call",
  headers: "call",
  select: "response",
  errors: "response",
  app: "response",
};

const BACKEND_FIELD_SECTION: Record<string, BackendSection> = {
  name: "basics",
  base_url: "basics",
  enabled: "basics",
  probe_path: "basics",
  auth: "auth",
  scopes: "auth",
  api_key_ref: "auth",
  api_key_header: "auth",
  headers: "advanced",
  timeout_seconds: "advanced",
  stream_idle_timeout_seconds: "advanced",
  stream_total_timeout_seconds: "advanced",
  endpoints: "advanced",
};

const APP_FIELD_SECTION: Record<string, Section> = { name: "basics", title: "basics", description: "basics", html_url: "basics", enabled: "basics", display: "basics", tools: "basics" };

/** The section that shows a field ("errors.0.status" -> response); JSON for anything unknown. */
export function sectionOf(kind: CatalogKind, field: string): Section {
  const top = field.split(".")[0];
  const map: Record<string, Section> = kind === "tools" ? TOOL_FIELD_SECTION : kind === "apps" ? APP_FIELD_SECTION : BACKEND_FIELD_SECTION;
  return map[top] ?? "json";
}

/** DOM id of a field's input; problems jump there. */
export function fieldDomId(field: string): string {
  return `catalog-field-${field.replace(/[^A-Za-z0-9_-]+/g, "-")}`;
}

/**
 * Focuses the most specific element there is for a field ("errors.0.status", else "errors.0",
 * else "errors"), scrolled into view. False when the section shows none of them.
 */
export function focusField(field: string): boolean {
  const parts = field.split(".");
  for (let n = parts.length; n > 0; n--) {
    const element = document.getElementById(fieldDomId(parts.slice(0, n).join(".")));
    if (element) {
      element.scrollIntoView({ block: "center", behavior: "smooth" });
      const focusable = element.matches("input, textarea, select, button, [tabindex]") ? element : element.querySelector<HTMLElement>("input, textarea, select, button");
      (focusable ?? element).focus({ preventScroll: true });
      return true;
    }
  }
  return false;
}
