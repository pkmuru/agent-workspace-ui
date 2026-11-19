import { Code, ScrollArea, Stack, Text } from "@mantine/core";

function pretty(value: unknown, text?: string): string {
  if (value !== undefined) return JSON.stringify(value, null, 2);
  return text ?? "";
}

/** Raw view for tools without a renderer, or results that fail schema validation. */
export function JsonFallback({ title, value, text }: { title?: string; value?: unknown; text?: string }) {
  const content = pretty(value, text);
  if (!content) return null;
  return (
    <Stack gap={4}>
      {title && (
        <Text size="xs" c="dimmed" fw={600} tt="uppercase">
          {title}
        </Text>
      )}
      <ScrollArea.Autosize mah={280}>
        <Code block fz="xs" style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
          {content}
        </Code>
      </ScrollArea.Autosize>
    </Stack>
  );
}
