import type { CallToolResult } from "@modelcontextprotocol/client";
import { createContext, useContext } from "react";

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
