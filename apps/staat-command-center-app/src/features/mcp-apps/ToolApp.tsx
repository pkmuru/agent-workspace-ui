import { Alert, Button, Group, Loader, Stack, Text } from "@mantine/core";
import { IconAlertTriangle, IconLayoutSidebarRightExpand } from "@tabler/icons-react";
import { lazy, Suspense, useContext, useEffect, useRef } from "react";
import type { ToolCallView } from "@/lib/agent-server/agentTypes";
import { AppPanelContext } from "./appPanel";
import { useAppPage, useMcpToken } from "./useMcpApps";

const McpAppFrame = lazy(() => import("./McpAppFrame"));

function Loading({ title }: { title: string }) {
  return (
    <Group gap="xs">
      <Loader size="xs" />
      <Text size="sm" c="dimmed">Loading {title}…</Text>
    </Group>
  );
}

/**
 * A tool call's result in its app (MCP Apps), where the call shows in the conversation. The app's
 * record says where it goes first: here, or the side panel (`display: drawer`); the user moves it
 * either way. Only one place shows it at a time: moving the page reloads it with the same call.
 */
export function ToolApp({ call, uri, title, live = false }: {
  call: ToolCallView;
  uri: string;
  title: string;
  /** The call ran while the chat was open: an app that goes to the panel opens there by itself. */
  live?: boolean;
}) {
  const panel = useContext(AppPanelContext);
  const getToken = useMcpToken();
  const page = useAppPage(uri);
  const display = page.data?.display;
  const inPanel = panel?.shown === call.id;
  const movedHere = panel?.inline.has(call.id) ?? false;
  const open = panel ? () => panel.open({ call, uri, title }) : undefined;

  // An app that goes to the panel opens there by itself, once, when its call finished while the
  // chat was open and on screen at full size; otherwise (a conversation opened later, a docked or
  // background chat) it waits for a click.
  const autoOpen = useRef(live);
  useEffect(() => {
    if (!autoOpen.current || display === undefined) return;
    autoOpen.current = false;
    if (display === "drawer" && !movedHere && panel?.opensItself) open?.();
  }, [display]);

  if (page.isPending || getToken === null) return <Loading title={title} />;
  if (page.isError) {
    return (
      <Alert variant="light" color="orange" icon={<IconAlertTriangle size={16} />} p="xs">
        <Text size="sm">{title} could not be shown: {page.error.message}</Text>
      </Alert>
    );
  }

  if (inPanel) {
    return (
      <Group justify="space-between" gap="xs">
        <Text size="sm" c="dimmed">{title} is open in the side panel.</Text>
        <Button size="compact-sm" variant="subtle" onClick={() => panel.showInline(call.id)}>Show it here</Button>
      </Group>
    );
  }
  if (panel && open && page.data.display === "drawer" && !movedHere) {
    return (
      <Group justify="space-between" gap="xs">
        <Text size="sm">{title}</Text>
        <Group gap={4}>
          <Button size="compact-sm" leftSection={<IconLayoutSidebarRightExpand size={14} />} onClick={open}>Open</Button>
          <Button size="compact-sm" variant="subtle" onClick={() => panel.showInline(call.id)}>Show it here</Button>
        </Group>
      </Group>
    );
  }
  return (
    <Stack gap={4}>
      <Suspense fallback={<Loading title={title} />}>
        <McpAppFrame call={call} page={page.data} title={title} mode="inline" getToken={getToken}
          onDisplayMode={open ? (mode) => {
            if (mode !== "fullscreen") return "inline";
            open();
            return "fullscreen";
          } : undefined} />
      </Suspense>
      {open && (
        <Group justify="flex-end">
          <Button size="compact-xs" variant="subtle" color="gray" leftSection={<IconLayoutSidebarRightExpand size={14} />} onClick={open}>
            Open in the side panel
          </Button>
        </Group>
      )}
    </Stack>
  );
}
