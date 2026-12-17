import { Alert, Card, Stack, Text, Title } from "@mantine/core";
import { resultText, useAppHost } from "@/AppHostContext";

/**
 * The sample MCP app, and the simplest kind: it shows what it is opened with, and calls nothing.
 * Its tool, hello_greet, has no backend: the agent calls it with a name, and the page greets that
 * name. Everything it shows comes from useAppHost().
 */
export function HelloApp() {
  const { toolInput, toolResult, cancelled } = useAppHost();
  const name = typeof toolInput?.name === "string" && toolInput.name.trim() ? toolInput.name.trim() : undefined;

  return (
    <Card withBorder padding="md">
      <Stack gap="xs">
        <Text size="xs" c="dimmed">hello_greet{name ? ` · ${name}` : ""}</Text>
        {cancelled ? (
          <Text c="dimmed">The tool call was cancelled.</Text>
        ) : toolResult?.isError ? (
          <Alert color="red" variant="light">{resultText(toolResult) || "hello_greet failed."}</Alert>
        ) : name ? (
          <Title order={3}>Hello, {name}!</Title>
        ) : (
          <Text c="dimmed">Waiting for a name…</Text>
        )}
      </Stack>
    </Card>
  );
}
