import { Alert, Anchor, Button, Group, Stack, Text, Textarea } from "@mantine/core";
import { useHotkeys } from "@mantine/hooks";
import { IconPlayerPlay } from "@tabler/icons-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { appUri } from "@/features/catalog/spec/appResource";
import type { CatalogEntry } from "@/features/catalog/spec/catalogSchema";
import { AppPreview } from "@/features/mcp-apps/AppPreview";
import { Panel } from "@/ui/entryUi";
import { MOD_KEY, TEST_PANEL_ID } from "./TestPanel";
import { appOnlyResult, argFields, argsToSend, initialArgs } from "./testing";

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);

/** The arguments a test starts with: the examples and defaults of the first tool that opens the app. */
export function startingArgs(openers: readonly CatalogEntry[]): Record<string, unknown> {
  const opener = openers[0];
  const spec = opener ? (opener.published ?? opener.draft) : undefined;
  return argsToSend(initialArgs(argFields(spec?.input_schema), null));
}

/** The text as the arguments of a tool call: a JSON object, or why not. */
export function parseArgs(text: string): { args: Record<string, unknown> } | { error: string } {
  if (!text.trim()) return { args: {} };
  try {
    const value: unknown = JSON.parse(text);
    return isObject(value) ? { args: value } : { error: "The arguments must be a JSON object, e.g. {\"text\": \"gavinski\"}." };
  } catch (error) {
    return { error: `Not valid JSON: ${error instanceof Error ? error.message : String(error)}` };
  }
}

/**
 * The App catalog's Test: opens the published app with the arguments typed here, as a tool that
 * opens it and calls nothing would (AppPreview), without the agent. Below, the tools that open it,
 * each with its own Test.
 */
export function AppTestPanel({ name, published, changed, openers, focusOnMount, onTestTool }: {
  name: string;
  /** The published app; null while it is not published. */
  published: Record<string, unknown> | null;
  /** The draft differs from what is published (saved or not). */
  changed: boolean;
  /** The tools whose app this is. */
  openers: readonly CatalogEntry[];
  focusOnMount: boolean;
  onTestTool: (tool: string) => void;
}) {
  const [text, setText] = useState(() => JSON.stringify(startingArgs(openers), null, 2));
  const [opened, setOpened] = useState<{ args: Record<string, unknown>; run: number } | null>(null);
  const [error, setError] = useState<string>();
  const rootRef = useRef<HTMLDivElement>(null);
  const title = typeof published?.title === "string" && published.title ? published.title : name;
  const result = useMemo(() => (opened ? appOnlyResult(title, opened.args) : null), [opened, title]);
  const canOpen = !!published && published.enabled !== false;

  useEffect(() => {
    if (!focusOnMount) return;
    rootRef.current?.scrollIntoView({ block: "start" });
    rootRef.current?.querySelector<HTMLElement>("textarea")?.focus({ preventScroll: true });
  }, [focusOnMount]);

  const open = () => {
    if (!canOpen) return;
    const parsed = parseArgs(text);
    if ("error" in parsed) return setError(parsed.error);
    setError(undefined);
    setOpened((prev) => ({ args: parsed.args, run: (prev?.run ?? 0) + 1 }));
  };
  useHotkeys([["mod+Enter", open]], []);

  return (
    <Panel title="Test" id={TEST_PANEL_ID}>
      <Stack gap="sm" ref={rootRef}>
        <Text size="xs" c="dimmed">
          Opens the app with these arguments, as a tool that opens it would, in the chat's sandbox and without the agent. The page's own tool calls run as you.
        </Text>
        {!published ? (
          <Alert color="gray" variant="light" p="xs">
            Publish the app to test it: the MCP server offers only published apps. An app without a tool is not offered to agents, so publishing it alone changes nothing for them.
          </Alert>
        ) : published.enabled === false ? (
          <Alert color="gray" variant="light" p="xs">The app is turned off (Enabled), so the MCP server does not offer its page.</Alert>
        ) : changed && (
          <Text size="xs" c="orange">This shows the published app, not your draft.</Text>
        )}
        <Textarea label="Arguments (JSON)" description="What the agent would pass to a tool that opens the app; the page gets them as the call's input and result."
          autosize minRows={3} maxRows={12} styles={{ input: { fontFamily: "var(--mantine-font-family-monospace)" } }}
          value={text} onChange={(event) => setText(event.currentTarget.value)} error={error} />
        <Group gap="xs">
          <Button leftSection={<IconPlayerPlay size={16} />} onClick={open} disabled={!canOpen}>{opened ? "Open again" : "Open the app"}</Button>
          <Text size="xs" c="dimmed">{MOD_KEY} + Enter</Text>
        </Group>
        {opened && result && (
          <AppPreview key={opened.run} uri={appUri(name)} title={title} toolName={openers[0]?.name ?? name} args={opened.args} result={result} />
        )}
        <Stack gap={4}>
          <Text size="sm" fw={700}>Tools that open it</Text>
          {openers.length === 0 ? (
            <Text size="sm" c="dimmed">None yet: agents cannot open this app until a tool names it.</Text>
          ) : openers.map((tool) => (
            <Group key={tool.name} gap="xs">
              <Text size="sm" ff="monospace">{tool.name}</Text>
              <Anchor component="button" type="button" size="xs" onClick={() => onTestTool(tool.name)}>Test it</Anchor>
            </Group>
          ))}
        </Stack>
      </Stack>
    </Panel>
  );
}
