import { Stack, Text } from "@mantine/core";
import { useMemo } from "react";
import { CodePreview } from "@/ui/CodePreview";

/** Raw view for tools without a renderer, or results that fail schema validation. */
export function JsonFallback({ title, value, text }: { title?: string; value?: unknown; text?: string }) {
  const content = useMemo(() => (value !== undefined ? JSON.stringify(value, null, 2) : (text ?? "")), [value, text]);
  if (!content) return null;
  return (
    <Stack gap={4}>
      {title && (
        <Text size="xs" c="dimmed" fw={600} tt="uppercase">
          {title}
        </Text>
      )}
      <CodePreview text={content} maxLines={40} maxChars={8000} mah={320} />
    </Stack>
  );
}
