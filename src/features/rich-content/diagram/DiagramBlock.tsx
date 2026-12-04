import { Box, Text, useComputedColorScheme } from "@mantine/core";
import { IconDownload } from "@tabler/icons-react";
import { memo, useEffect, useState } from "react";
import { BlockAction, BlockFrame } from "@/features/rich-content/BlockFrame";
import { BlockFallback } from "@/features/rich-content/lazyBlocks";
import { downloadText } from "@/features/rich-content/download";
import { fileBaseName } from "@/features/rich-content/table/csv";
import { CodePreview } from "@/ui/CodePreview";
import { CopyIcon } from "@/ui/entryUi";

let nextId = 0;

/**
 * Draws mermaid source as SVG. The library is large, so it loads with the first
 * diagram. "strict" makes mermaid escape the text in the source and drop its click
 * handlers: the source comes from a model or a tool, not from us.
 */
async function drawDiagram(code: string, dark: boolean): Promise<string> {
  const { default: mermaid } = await import("mermaid");
  mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: dark ? "dark" : "default", suppressErrorRendering: true });
  const { svg } = await mermaid.render(`rich-diagram-${nextId++}`, code);
  return svg;
}

type Drawing = { state: "loading" } | { state: "drawn"; svg: string } | { state: "failed"; message: string };

/** A diagram (flowchart, sequence, entity-relationship, Gantt ...) from mermaid source. */
export const DiagramBlock = memo(function DiagramBlock({ code, title }: { code: string; title?: string }) {
  const dark = useComputedColorScheme("light") === "dark";
  const [drawing, setDrawing] = useState<Drawing>({ state: "loading" });

  useEffect(() => {
    let current = true;
    drawDiagram(code, dark).then(
      (svg) => current && setDrawing({ state: "drawn", svg }),
      (error: unknown) => current && setDrawing({ state: "failed", message: error instanceof Error ? error.message : String(error) }),
    );
    return () => {
      current = false;
    };
  }, [code, dark]);

  return (
    <BlockFrame
      title={title}
      actions={
        <>
          <CopyIcon value={code} label="Copy diagram source" />
          {drawing.state === "drawn" && (
            <BlockAction
              label="Download SVG"
              icon={IconDownload}
              onClick={() => downloadText(`${fileBaseName(title, "diagram")}.svg`, drawing.svg, "image/svg+xml")}
            />
          )}
        </>
      }
    >
      {drawing.state === "loading" && <BlockFallback />}
      {drawing.state === "drawn" && (
        // The SVG is mermaid's own output, made under securityLevel "strict".
        <Box style={{ overflowX: "auto", textAlign: "center" }} data-testid="diagram" dangerouslySetInnerHTML={{ __html: drawing.svg }} />
      )}
      {drawing.state === "failed" && (
        <>
          <Text size="xs" c="dimmed">
            This diagram could not be drawn: {drawing.message.split("\n")[0]}
          </Text>
          <CodePreview text={code} />
        </>
      )}
    </BlockFrame>
  );
});

/** A ```mermaid fence in an answer. */
export function MermaidFence({ body }: { body: string }) {
  return <DiagramBlock code={body} />;
}
