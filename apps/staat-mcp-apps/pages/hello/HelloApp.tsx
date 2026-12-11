import { Alert, Button, Card, Group, Stack, Text, Title } from "@mantine/core";
import type { CallToolResult } from "@modelcontextprotocol/client";
import { useState } from "react";
import { z } from "zod";
import { resultText, useAppHost } from "@/AppHostContext";

/** What the say_hello tool returns as `structuredContent`. */
const helloResultSchema = z.object({ greeting: z.string(), servedAt: z.string() });

/**
 * The sample MCP app: shows the greeting of the say_hello tool, and asks the MCP server for a new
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
      const result = await callTool("say_hello", { name });
      if (result.isError) setError(resultText(result) || "say_hello failed.");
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
          say_hello{name ? ` · ${name}` : ""}
        </Text>
        {cancelled ? (
          <Text c="dimmed">The tool call was cancelled.</Text>
        ) : shown?.isError ? (
          <Alert color="red" variant="light">
            {resultText(shown) || "say_hello failed."}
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
