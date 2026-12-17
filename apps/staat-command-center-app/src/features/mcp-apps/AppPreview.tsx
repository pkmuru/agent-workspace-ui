import { Alert, Badge, Box, Button, Group, Loader, SegmentedControl, Stack, Table, Text } from "@mantine/core";
import type { CallToolResult } from "@modelcontextprotocol/client";
import { IconAlertTriangle, IconRefresh } from "@tabler/icons-react";
import { lazy, Suspense, useCallback, useMemo, useRef, useState } from "react";
import { config } from "@/config";
import type { ToolCallView } from "@/lib/agent-server/agentTypes";
import type { PageToolCall } from "./appHosting";
import { useAppPage, useMcpToken } from "./useMcpApps";

const McpAppFrame = lazy(() => import("./McpAppFrame"));

/** The page in its panel layout: as tall as the chat's side panel is on a laptop. */
const PANEL_HEIGHT = 560;
/** The page's tool calls listed, newest first. */
const CALLS_SHOWN = 20;

const OUTCOME = {
  ok: { color: "teal", label: "ok" },
  error: { color: "red", label: "failed" },
  refused: { color: "orange", label: "refused" },
} as const;

/** The call a test opens the app with, as the agent would have streamed it. */
function testCall(toolName: string, args: Record<string, unknown>, result: CallToolResult): ToolCallView {
  const resultText = result.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("\n");
  return {
    id: "app-test",
    name: toolName,
    argsText: JSON.stringify(args),
    args,
    status: "complete",
    declined: false,
    resultText,
    result: result.structuredContent,
    artifact: result.structuredContent ? { structured_content: result.structuredContent } : undefined,
  };
}

/**
 * An app opened by a test, without the agent: its page as the MCP server serves it (the published
 * app), in the chat's own sandbox and under the same rule for its tool calls, with the arguments
 * and result a tool call would give it. Inline or as in the side panel, and the tool calls the page
 * makes, so a tool missing from the app's list shows at once. Each test is a new page: the parent
 * gives each one a new `key`.
 */
export function AppPreview({ uri, title, toolName, args, result }: {
  uri: string;
  title: string;
  /** The tool the test stands for: the one that opens the app. */
  toolName: string;
  args: Record<string, unknown>;
  result: CallToolResult;
}) {
  const getToken = useMcpToken();
  const page = useAppPage(uri);
  const [mode, setMode] = useState<"inline" | "fullscreen">("inline");
  const [calls, setCalls] = useState<(PageToolCall & { id: number })[]>([]);
  const lastId = useRef(0);
  const call = useMemo(() => testCall(toolName, args, result), [toolName, args, result]);
  const onToolCall = useCallback((made: PageToolCall) => {
    const id = ++lastId.current;
    setCalls((prev) => [{ ...made, id }, ...prev].slice(0, CALLS_SHOWN));
  }, []);

  if (!config.mcpServerUrl) {
    return <Alert color="gray" variant="light" p="xs">Apps cannot be tested: set mcpServerUrl in src/config/api.config.ts.</Alert>;
  }
  if (page.isPending || getToken === null) {
    return <Group gap="xs"><Loader size="xs" /><Text size="sm" c="dimmed">Loading {title} from the MCP server…</Text></Group>;
  }
  if (page.isError) {
    return (
      <Alert variant="light" color="orange" icon={<IconAlertTriangle size={16} />} p="xs" title={`${title} could not be loaded`}>
        <Stack gap={6}>
          <Text size="sm">{page.error.message}</Text>
          <Text size="xs" c="dimmed">
            The MCP server offers only published, enabled apps, and picks up a publish within seconds. It fetches the page from its URL, which must be reachable from the server.
          </Text>
          <Button size="compact-xs" variant="light" w="fit-content" leftSection={<IconRefresh size={12} />} onClick={() => void page.refetch()}>Try again</Button>
        </Stack>
      </Alert>
    );
  }

  return (
    <Stack gap="xs">
      <Group justify="space-between" gap="xs">
        <SegmentedControl size="xs" value={mode} onChange={(value) => setMode(value as "inline" | "fullscreen")}
          data={[{ label: "Inline", value: "inline" }, { label: "Side panel", value: "fullscreen" }]} />
        <Button size="compact-xs" variant="subtle" color="gray" leftSection={<IconRefresh size={12} />} loading={page.isFetching} onClick={() => void page.refetch()}>
          Reload the page
        </Button>
      </Group>
      <Box style={{ border: "1px solid var(--mantine-color-default-border)", borderRadius: "var(--mantine-radius-sm)", overflow: "hidden", height: mode === "fullscreen" ? PANEL_HEIGHT : undefined }}>
        <Suspense fallback={<Group gap="xs" p="xs"><Loader size="xs" /><Text size="sm" c="dimmed">Loading {title}…</Text></Group>}>
          {/* A new mode is a new page, as in the chat, where moving an app reloads it with the same call. */}
          <McpAppFrame key={`${mode}:${page.dataUpdatedAt}`} call={call} page={page.data} title={title} mode={mode} getToken={getToken} onToolCall={onToolCall}
            onDisplayMode={(wanted) => {
              const next = wanted === "fullscreen" ? "fullscreen" : "inline";
              setMode(next);
              return next;
            }} />
        </Suspense>
      </Box>
      <Box>
        <Text size="sm" fw={700}>The page's tool calls</Text>
        <Text size="xs" c="dimmed" mb={4}>
          Each runs as you, without the agent. The page may call the tools its app lists and the tools that open it{page.data.tools.length ? `: here ${page.data.tools.join(", ")}` : "; this app lists none"}.
        </Text>
        {calls.length === 0 ? <Text size="sm" c="dimmed">None yet.</Text> : (
          <Table withTableBorder verticalSpacing={4} fz="sm">
            <Table.Tbody>
              {calls.map((made) => (
                <Table.Tr key={made.id}>
                  <Table.Td ff="monospace">{made.tool}</Table.Td>
                  <Table.Td><Badge size="xs" variant="light" color={OUTCOME[made.outcome].color}>{OUTCOME[made.outcome].label}</Badge></Table.Td>
                  <Table.Td c="dimmed">{made.outcome === "refused" ? "" : `${made.ms} ms`}</Table.Td>
                  <Table.Td c="dimmed" style={{ overflowWrap: "anywhere" }}>{made.message ?? ""}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        )}
      </Box>
    </Stack>
  );
}
