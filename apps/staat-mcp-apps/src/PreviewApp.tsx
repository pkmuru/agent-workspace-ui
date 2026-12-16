import { Alert, Center, Loader, Stack, Text } from "@mantine/core";
import type { CallToolResult } from "@modelcontextprotocol/client";
import { type ComponentType, useEffect, useMemo, useState } from "react";
import { type AppHost, AppHostContext, type DisplayMode } from "./AppHostContext";
import { log } from "./log";
import { PageShell } from "./PageShell";

/** Sample data for a page opened on its own, outside a chat (`/<name>/` in a browser). */
export interface AppMock {
  toolInput: Record<string, unknown>;
  toolResult: CallToolResult;
  /** Answers the page's tool calls in the preview; without it, a call gets `toolResult` again. */
  callTool?: (name: string, args: Record<string, unknown>) => CallToolResult | Promise<CallToolResult>;
}

const PREVIEW_MODES: readonly DisplayMode[] = ["inline", "fullscreen"];

/**
 * A page opened on its own, not in a chat: it shows its sample data, so it can be built and
 * checked in a browser without a host. The sample data loads only here, never in a chat.
 */
export function PreviewApp({ Page, loadMock }: { Page: ComponentType; loadMock: () => Promise<AppMock> }) {
  const [mock, setMock] = useState<AppMock>();
  const [error, setError] = useState<string>();
  // As a chat would: the page can ask for the full view and back.
  const [displayMode, setDisplayMode] = useState<DisplayMode>("inline");

  useEffect(() => {
    loadMock().then(setMock, (e: unknown) => {
      log.error("The sample data did not load", e);
      setError(e instanceof Error ? e.message : String(e));
    });
  }, [loadMock]);

  const host = useMemo<AppHost | undefined>(
    () =>
      mock && {
        toolInput: mock.toolInput,
        toolResult: mock.toolResult,
        cancelled: false,
        callTool: async (name, args = {}) => (mock.callTool ? mock.callTool(name, args) : mock.toolResult),
        openLink: async (url) => void window.open(url, "_blank", "noopener,noreferrer"),
        displayMode,
        availableDisplayModes: PREVIEW_MODES,
        requestDisplayMode: async (mode) => {
          const shown = mode === "fullscreen" ? "fullscreen" : "inline";
          setDisplayMode(shown);
          return shown;
        },
      },
    [mock, displayMode],
  );

  return (
    <PageShell>
      <Stack gap="xs" p="sm">
        <Text size="xs" c="dimmed">
          Preview with sample data. In a chat, this app shows the tool's real input and result.
        </Text>
        {error ? (
          <Alert color="red" title="The sample data did not load">
            {error}
          </Alert>
        ) : !host ? (
          <Center p="md">
            <Loader size="sm" />
          </Center>
        ) : (
          <AppHostContext.Provider value={host}>
            <Page />
          </AppHostContext.Provider>
        )}
      </Stack>
    </PageShell>
  );
}
