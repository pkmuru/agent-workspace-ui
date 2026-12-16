import { useQuery } from "@tanstack/react-query";
import { useContext } from "react";
import { AuthContext } from "@/auth/AuthContext";
import { config } from "@/config";

const load = () => import("./mcpAppsClient");

const KEY = {
  tools: ["mcp-apps", "tools"] as const,
  page: (uri: string) => ["mcp-apps", "page", uri] as const,
};

/** The user's MCP token (undefined: a local MCP server without sign-in), or null outside the app. */
export function useMcpToken() {
  return useContext(AuthContext)?.getMcpToken ?? null;
}

/**
 * The MCP server's tools that have an app (tool name -> its ui:// resource). Asked once and kept
 * for 5 minutes, as the user; an MCP server that can't be reached just means no apps (tool calls
 * show as before).
 */
export function useAppTools() {
  const getToken = useMcpToken();
  return useQuery({
    queryKey: KEY.tools,
    queryFn: async () => (await load()).listAppTools(getToken!),
    enabled: !!config.mcpServerUrl && getToken !== null,
    staleTime: 5 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

/**
 * The ui:// resource of the app that shows a tool call's result, or undefined. The agent calls a
 * tool by the name the MCP server lists it under (a catalog tool's `<group>_<name>`, as skills and
 * the agents' prompt name it), so the names match as they are.
 */
export function useToolAppUri(callName: string): string | undefined {
  return useAppTools().data?.get(callName);
}

/** An app's page, read from the MCP server once a minute at most: staat-mcp keeps it as long. */
export function useAppPage(uri: string) {
  const getToken = useMcpToken();
  return useQuery({
    queryKey: KEY.page(uri),
    queryFn: async () => (await load()).readAppPage(getToken!, uri),
    enabled: getToken !== null,
    staleTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
}
