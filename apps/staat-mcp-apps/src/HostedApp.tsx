import { Alert, Center, Loader } from "@mantine/core";
import type { CallToolResult } from "@modelcontextprotocol/client";
import { type McpUiHostContext, useApp } from "@modelcontextprotocol/ext-apps/react";
import { type ComponentType, useCallback, useMemo, useState } from "react";
import { type AppHost, AppHostContext, type DisplayMode } from "./AppHostContext";
import { log } from "./log";
import { PageShell } from "./PageShell";

const NO_CHOICE: readonly DisplayMode[] = ["inline"];

/**
 * A page inside a chat: connects to the host (the MCP Apps handshake over postMessage), passes the
 * tool's input and result to the page and the page's tool calls to the host.
 */
export function HostedApp({ name, version, Page }: { name: string; version: string; Page: ComponentType }) {
  const [toolInput, setToolInput] = useState<Record<string, unknown>>();
  const [toolResult, setToolResult] = useState<CallToolResult>();
  const [cancelled, setCancelled] = useState(false);
  const [hostContext, setHostContext] = useState<McpUiHostContext>();

  const { app, error } = useApp({
    appInfo: { name, version },
    capabilities: {},
    // Before the handshake: the host may send the input and the result right after it.
    onAppCreated: (created) => {
      created.ontoolinput = (params) => setToolInput(params.arguments ?? {});
      created.ontoolresult = (result) => setToolResult(result);
      created.ontoolcancelled = () => setCancelled(true);
      created.onhostcontextchanged = (changed) => setHostContext((previous) => ({ ...(previous ?? created.getHostContext()), ...changed }));
      // The host waits for this answer before it removes the page; there is nothing to save.
      created.onteardown = () => ({});
      created.onerror = (e) => log.error("The connection to the host failed", e);
    },
  });

  const callTool = useCallback(
    (tool: string, args: Record<string, unknown> = {}) => {
      if (!app) return Promise.reject(new Error("Not connected to the host yet"));
      return app.callServerTool({ name: tool, arguments: args });
    },
    [app],
  );
  const openLink = useCallback(
    async (url: string) => {
      if (!app) throw new Error("Not connected to the host yet");
      const { isError } = await app.openLink({ url });
      if (isError) throw new Error("The chat did not open the link.");
    },
    [app],
  );
  const requestDisplayMode = useCallback(
    async (mode: DisplayMode) => {
      if (!app) throw new Error("Not connected to the host yet");
      return (await app.requestDisplayMode({ mode })).mode;
    },
    [app],
  );

  const context = hostContext ?? app?.getHostContext();
  const displayMode = context?.displayMode ?? "inline";
  const availableDisplayModes = context?.availableDisplayModes ?? NO_CHOICE;
  const host = useMemo<AppHost>(
    () => ({ toolInput, toolResult, cancelled, callTool, openLink, displayMode, availableDisplayModes, requestDisplayMode }),
    [toolInput, toolResult, cancelled, callTool, openLink, displayMode, availableDisplayModes, requestDisplayMode],
  );

  const colorScheme = context?.theme;
  return (
    <PageShell colorScheme={colorScheme}>
      {error ? (
        <Alert color="red" title="This app could not connect to the chat">
          {error.message}
        </Alert>
      ) : !app ? (
        <Center p="md">
          <Loader size="sm" />
        </Center>
      ) : (
        <AppHostContext.Provider value={host}>
          <Page />
        </AppHostContext.Provider>
      )}
    </PageShell>
  );
}
