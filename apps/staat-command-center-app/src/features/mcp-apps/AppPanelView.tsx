import { ActionIcon, Alert, Box, Group, Loader, Text, Tooltip } from "@mantine/core";
import { IconAppWindow, IconArrowLeft, IconArrowsMaximize, IconArrowsMinimize, IconLayoutSidebarRightCollapse, IconX } from "@tabler/icons-react";
import { lazy, Suspense, useEffect, useRef } from "react";
import type { OpenedApp } from "./appPanel";
import { useAppPage, useMcpToken } from "./useMcpApps";
import classes from "./mcpApps.module.css";

const McpAppFrame = lazy(() => import("./McpAppFrame"));

/**
 * An app in the chat's side panel, as an HTML preview shows there: beside the conversation, or
 * over it where there is no room. The page fills the panel (the MCP Apps "fullscreen" mode).
 */
export function AppPanelView({ app, onClose, onShowInline, back = false, maximised, onToggleMaximised }: {
  app: OpenedApp;
  onClose: () => void;
  /** Back into the conversation, where the call shows. */
  onShowInline: () => void;
  /** The panel covers the conversation: an arrow back to it in place of the close button. */
  back?: boolean;
  maximised?: boolean;
  /** Given where the panel shares the width with the conversation. */
  onToggleMaximised?: () => void;
}) {
  const page = useAppPage(app.uri);
  const getToken = useMcpToken();
  const root = useRef<HTMLDivElement>(null);

  // Keyboard and screen-reader users land on the app they opened.
  useEffect(() => {
    root.current?.focus();
  }, [app.call.id]);

  return (
    <div ref={root} tabIndex={-1} role="region" aria-label={`App: ${app.title}`} className={classes.panel}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        onClose();
      }}>
      <Group className={classes.panelHeader} px="sm" py={8} gap="xs" wrap="nowrap" justify="space-between">
        <Group gap={6} wrap="nowrap" style={{ minWidth: 0 }}>
          {back && (
            <Tooltip label="Back to the chat">
              <ActionIcon variant="subtle" color="gray" onClick={onClose} aria-label="Back to the chat">
                <IconArrowLeft size={18} />
              </ActionIcon>
            </Tooltip>
          )}
          <IconAppWindow size={18} stroke={1.5} style={{ flexShrink: 0 }} aria-hidden />
          <Text size="sm" fw={600} truncate>
            {app.title}
          </Text>
        </Group>
        <Group gap={4} wrap="nowrap" style={{ flexShrink: 0 }}>
          <Tooltip label="Show it in the conversation">
            <ActionIcon variant="subtle" color="gray" onClick={onShowInline} aria-label="Show it in the conversation">
              <IconLayoutSidebarRightCollapse size={18} />
            </ActionIcon>
          </Tooltip>
          {onToggleMaximised && (
            <Tooltip label={maximised ? "Show the chat beside it" : "Use the whole width"}>
              <ActionIcon variant="subtle" color="gray" onClick={onToggleMaximised} aria-label={maximised ? "Show the chat beside it" : "Use the whole width"}>
                {maximised ? <IconArrowsMinimize size={18} /> : <IconArrowsMaximize size={18} />}
              </ActionIcon>
            </Tooltip>
          )}
          {!back && (
            <Tooltip label="Close the app">
              <ActionIcon variant="subtle" color="gray" onClick={onClose} aria-label="Close the app">
                <IconX size={18} />
              </ActionIcon>
            </Tooltip>
          )}
        </Group>
      </Group>
      <Box className={classes.panelBody}>
        {page.isError ? (
          <Alert variant="light" color="orange" m="sm">{app.title} could not be shown: {page.error.message}</Alert>
        ) : page.data && getToken !== null ? (
          <Suspense fallback={<Loader size="sm" m="sm" />}>
            <McpAppFrame call={app.call} page={page.data} title={app.title} mode="fullscreen" getToken={getToken}
              onDisplayMode={(mode) => {
                if (mode !== "inline") return "fullscreen";
                onShowInline();
                return "inline";
              }} />
          </Suspense>
        ) : (
          <Loader size="sm" m="sm" />
        )}
      </Box>
    </div>
  );
}
