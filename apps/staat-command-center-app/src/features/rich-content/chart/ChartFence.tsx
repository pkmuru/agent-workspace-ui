import { Code, Stack, Text } from "@mantine/core";
import { Suspense, useMemo } from "react";
import { ChartBlockSchema } from "@/features/rich-content/blockSchema";
import { BlockFallback, LazyChart } from "@/features/rich-content/lazyBlocks";

/** The chart a ```chart fence describes (JSON; `"type": "chart"` may be left out), or null. */
export function parseChartFence(body: string) {
  try {
    const value: unknown = JSON.parse(body);
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const parsed = ChartBlockSchema.safeParse({ ...value, type: "chart" });
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** A ```chart fence in an answer. What is not a chart stays the code it was, with a note. */
export function ChartFence({ body }: { body: string }) {
  const block = useMemo(() => parseChartFence(body), [body]);
  if (!block) {
    return (
      <Stack gap={4}>
        <Code block>{body}</Code>
        <Text size="xs" c="dimmed">
          This chart could not be drawn: its description is not valid.
        </Text>
      </Stack>
    );
  }
  return (
    <Suspense fallback={<BlockFallback height={280} />}>
      <LazyChart block={block} />
    </Suspense>
  );
}
