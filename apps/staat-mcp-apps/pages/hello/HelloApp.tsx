import { Alert, Button, Card, Group, Stack, Text, Title } from "@mantine/core";
import type { CallToolResult } from "@modelcontextprotocol/client";
import { useState } from "react";
import { z } from "zod";
import { resultText, useAppHost } from "@/AppHostContext";

/** What the hello_greet tool returns as `structuredContent`. */
const helloResultSchema = z.object({ greeting: z.string(), servedAt: z.string() });

/**
 * The sample MCP app: shows the greeting of the hello_greet tool, and asks the MCP server for a new
 * one through the chat. Everything it shows comes from useAppHost().
 */
export function HelloApp() {
  const { toolInput, toolResult, cancelled, callTool } = useAppHost();
  const [latest, setLatest] = useState<CallToolResult>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const name = typeof toolInput?.name === "string" ? toolInput.name : undefined;
  const shown = latest ?? toolResult;
  const hello = helloResultSchema.safeParse(shown?.structuredContent);

  async function sayAgain() {
    setBusy(true);
    setError(undefined);
    try {
      const result = await callTool("hello_greet", { name });
      if (result.isError) setError(resultText(result) || "hello_greet failed.");
      else setLatest(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card withBorder padding="md">
      <Stack gap="xs">
        <Text size="xs" c="dimmed">
          hello_greet{name ? ` · ${name}` : ""}
        </Text>
        {cancelled ? (
          <Text c="dimmed">The tool call was cancelled.</Text>
        ) : shown?.isError ? (
          <Alert color="red" variant="light">
            {resultText(shown) || "hello_greet failed."}
          </Alert>
        ) : hello.success ? (
          <>
            <Title order={3}>{hello.data.greeting}</Title>
            <Text size="sm" c="dimmed">
              Served at {new Date(hello.data.servedAt).toLocaleTimeString()}
            </Text>
          </>
        ) : (
          <Text c="dimmed">Waiting for the greeting…</Text>
        )}
        <Group>
          <Button size="xs" onClick={sayAgain} loading={busy} disabled={!name || cancelled}>
            Say hello again
          </Button>
        </Group>
        {error && (
          <Alert color="red" variant="light">
            {error}
          </Alert>
        )}
      </Stack>
    </Card>
  );
}
