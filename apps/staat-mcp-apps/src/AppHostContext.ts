import type { CallToolResult } from "@modelcontextprotocol/client";
import { createContext, useContext } from "react";

/** Where the host shows the page (MCP Apps): in the conversation, filling a panel or the screen, or floating. */
export type DisplayMode = "inline" | "fullscreen" | "pip";

/**
 * What a page gets from the chat it is shown in (or, in a preview, from its sample data).
 * A page never signs in and holds no token: everything it needs comes through the host.
 */
export interface AppHost {
  /** The arguments the tool was called with; undefined until the host sends them. */
  toolInput: Record<string, unknown> | undefined;
  /** The tool's result; undefined while the tool still runs. */
  toolResult: CallToolResult | undefined;
  /** The tool call was cancelled (by the user or the host) before its result came. */
  cancelled: boolean;
  /**
   * Calls a tool of the same MCP server, through the host. A failure the tool reports comes back
   * with `isError: true`; a call that can't reach the tool throws.
   */
  callTool: (name: string, args?: Record<string, unknown>) => Promise<CallToolResult>;
  /** Asks the host to open a web link in the browser. Throws when the host refuses. */
  openLink: (url: string) => Promise<void>;
  /** Where the host shows the page now. Our chat: inline, or fullscreen in its side panel. */
  displayMode: DisplayMode;
  /** The places this host offers: offer a switch only to one of these. */
  availableDisplayModes: readonly DisplayMode[];
  /** Asks the host to show the page elsewhere; resolves with where the host shows it. */
  requestDisplayMode: (mode: DisplayMode) => Promise<DisplayMode>;
}

export const AppHostContext = createContext<AppHost | null>(null);

/** The page's host: the tool's input and result, and what the page can ask the host to do. */
export function useAppHost(): AppHost {
  const host = useContext(AppHostContext);
  if (!host) throw new Error("useAppHost must be used inside a page mounted with mountMcpApp");
  return host;
}

/** The text of a tool result's text blocks: what a page shows for `isError` results. */
export function resultText(result: CallToolResult): string {
  return result.content
    .flatMap((block) => (block.type === "text" ? [block.text] : []))
    .join("\n")
    .trim();
}
