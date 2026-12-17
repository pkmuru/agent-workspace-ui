import type { CallToolResult } from "@modelcontextprotocol/client";
import type { McpUiResourceCsp } from "@modelcontextprotocol/ext-apps/app-bridge";
import type { ToolCallView } from "@/lib/agent-server/agentTypes";

/*
 * The chat as a host of MCP apps (the MCP Apps extension): the rules that need no browser.
 * Type imports only, so this file costs the chat's first load nothing.
 */

/** Where the chat shows an app: in the conversation, or in the panel beside it. */
export type AppDisplay = "inline" | "drawer";

/** staat-mcp's key for an app's first place in our chat, beside the spec's `ui` (its catalog/apps.py). */
export const DISPLAY_META_KEY = "staat/display";
/** staat-mcp's key for the tools an app's page may call (the app's `tools` in the App catalog). */
export const TOOLS_META_KEY = "staat/tools";

/** An app's page as the MCP server serves it (resources/read). */
export interface AppPage {
  uri: string;
  html: string;
  csp: McpUiResourceCsp | undefined;
  display: AppDisplay;
  /** The tools the page may call besides the ones that open it (`_meta["staat/tools"]`). */
  tools: readonly string[];
}

/**
 * The resource of the app that shows a call's result, among the MCP server's tools that have one
 * (MCP tool name -> resource). The agent calls a tool by its own name after its key for the server
 * (`serverKey`): `staat_hello_greet` is the tool `hello_greet`. Only that name matches, so another
 * server's tool of the same name (`crm_hello_greet`) never does.
 */
export function appUriFor(callName: string, appTools: ReadonlyMap<string, string>, serverKey: string): string | undefined {
  const prefix = serverKey ? `${serverKey}_` : "";
  return callName.startsWith(prefix) ? appTools.get(callName.slice(prefix.length)) : undefined;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * The call's result as the MCP server sent it, rebuilt from what the agent streamed: the text the
 * model read, and the JSON. LangChain's MCP adapter keeps the JSON (`structuredContent`) as the
 * tool message's artifact; without it, the text when it is a JSON object. Only a call that
 * succeeded shows its app, so the result is never an error.
 */
export function toolResultOf(call: ToolCallView): CallToolResult {
  const artifact = call.artifact;
  const structured = isRecord(artifact) && isRecord(artifact.structured_content)
    ? artifact.structured_content
    : isRecord(call.result) ? call.result : undefined;
  return {
    content: call.resultText ? [{ type: "text", text: call.resultText }] : [],
    ...(structured ? { structuredContent: structured } : {}),
  };
}

/**
 * Whether a page may call a tool: the tools its app lists (`page.tools`, from the published
 * catalog, never from the page itself) and the tools that open it. A page's call runs as the user
 * and skips the agent's approval, so no other tool may run.
 */
export function mayCall(tool: string, page: Pick<AppPage, "uri" | "tools">, appTools: ReadonlyMap<string, string> | undefined): boolean {
  return page.tools.includes(tool) || appTools?.get(tool) === page.uri;
}

/** One tool call a page made, as a test of the app lists it: no arguments, no result. */
export interface PageToolCall {
  tool: string;
  outcome: "ok" | "error" | "refused";
  ms: number;
  /** Why it was refused or failed. */
  message?: string;
}

/** The text of a result that is an error, for the person testing the app. */
export function errorMessage(result: CallToolResult): string {
  const text = result.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join(" ").trim();
  return text || "The tool answered with an error.";
}

/** Where the MCP server says to show the app at first: `_meta["staat/display"]`, else inline. */
export function displayOf(meta: unknown): AppDisplay {
  return isRecord(meta) && meta[DISPLAY_META_KEY] === "drawer" ? "drawer" : "inline";
}

/** The tools the MCP server says the page may call: `_meta["staat/tools"]`, its strings only. */
export function pageToolsOf(meta: unknown): string[] {
  const tools = isRecord(meta) ? meta[TOOLS_META_KEY] : undefined;
  return Array.isArray(tools) ? tools.filter((tool): tool is string => typeof tool === "string" && tool.length > 0) : [];
}

// An origin a CSP may name: scheme, host (a leading *. allowed), port. Anything else (a path, a
// quote, a ";") is dropped, so a resource cannot add directives of its own.
const ORIGIN = /^https?:\/\/(\*\.)?[a-z0-9.-]+(:\d{1,5})?$/i;

function sources(domains: readonly string[] | undefined, ...always: string[]): string {
  const list = [...always, ...(domains ?? []).filter((domain) => ORIGIN.test(domain))];
  return list.length > 0 ? list.join(" ") : "'none'";
}

/**
 * The page's HTML under the content security policy its resource asks for (`_meta.ui.csp`), as the
 * MCP Apps spec maps it: scripts, styles, images, fonts and media only from `resourceDomains`; no
 * network of its own unless `connectDomains` names it; no frames, no base URL, no forms.
 */
export function withCsp(html: string, csp: McpUiResourceCsp | undefined): string {
  const resources = csp?.resourceDomains;
  const policy = [
    "default-src 'none'",
    `script-src ${sources(resources)}`,
    `style-src ${sources(resources, "'unsafe-inline'")}`,
    `img-src ${sources(resources, "data:", "blob:")}`,
    `font-src ${sources(resources, "data:")}`,
    `media-src ${sources(resources, "data:", "blob:")}`,
    `connect-src ${sources(csp?.connectDomains)}`,
    `frame-src ${sources(csp?.frameDomains)}`,
    `base-uri ${sources(csp?.baseUriDomains)}`,
    "form-action 'none'",
  ].join("; ");
  const meta = `<meta http-equiv="Content-Security-Policy" content="${policy}">`;
  const head = /<head(\s[^>]*)?>/i.exec(html);
  return head ? `${html.slice(0, head.index + head[0].length)}${meta}${html.slice(head.index + head[0].length)}` : `${meta}${html}`;
}
