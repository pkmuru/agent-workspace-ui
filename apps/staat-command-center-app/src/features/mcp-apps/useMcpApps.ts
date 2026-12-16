import { useQuery } from "@tanstack/react-query";
import { useContext } from "react";
import { AuthContext } from "@/auth/AuthContext";
import { config } from "@/config";
import { log } from "@/lib/log";
import { appUriFor } from "./appHosting";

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
 * show as before), with a warning in the console that says why.
 */
export function useAppTools() {
  const getToken = useMcpToken();
  return useQuery({
    queryKey: KEY.tools,
    queryFn: async () => {
      try {
        const tools = await (await load()).listAppTools(getToken!);
        log.info("MCP apps: the tools that have one", { url: config.mcpServerUrl, tools: Object.fromEntries(tools) });
        return tools;
      } catch (error) {
        log.warn("MCP apps: could not list the MCP server's tools, so no tool call shows an app", { url: config.mcpServerUrl, error: String(error) });
        throw error;
      }
    },
    enabled: !!config.mcpServerUrl && getToken !== null,
    staleTime: 5 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

/** The ui:// resource of the app that shows a tool call's result, or undefined (see appUriFor). */
export function useToolAppUri(callName: string): string | undefined {
  const tools = useAppTools().data;
  return tools ? appUriFor(callName, tools, config.mcpServerKey) : undefined;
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
