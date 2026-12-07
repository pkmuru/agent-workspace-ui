import { Stack } from "@mantine/core";
import { Suspense, memo } from "react";
import type { Block } from "./blockSchema";
import { BlockFallback, LazyChart, LazyDataTable } from "./lazyBlocks";
import { DiagramBlock } from "@/features/rich-content/diagram/DiagramBlock";
import { FileBlock } from "@/features/rich-content/file/FileBlock";
import { ImageBlock } from "@/features/rich-content/image/ImageBlock";

function BlockView({ block }: { block: Block }) {
  switch (block.type) {
    case "table":
      return (
        <Suspense fallback={<BlockFallback />}>
          <LazyDataTable title={block.title} columns={block.columns} rows={block.rows} />
        </Suspense>
      );
    case "chart":
      return (
        <Suspense fallback={<BlockFallback height={280} />}>
          <LazyChart block={block} />
        </Suspense>
      );
    case "diagram":
      return <DiagramBlock code={block.code} title={block.title} />;
    case "image":
      return <ImageBlock block={block} />;
    case "file":
      return <FileBlock block={block} />;
  }
}

/** The blocks a tool returned, one under the other. Keep the list's identity (see `blocksOf`). */
export const Blocks = memo(function Blocks({ blocks }: { blocks: readonly Block[] }) {
  return (
    <Stack gap="sm">
      {blocks.map((block, index) => (
        // A tool's result does not change once it is there, so the place is a stable key.
        <BlockView key={index} block={block} />
      ))}
    </Stack>
  );
});
