import { Modal, Text, useComputedColorScheme } from "@mantine/core";
import { IconArrowsMaximize, IconDownload, IconPhotoDown } from "@tabler/icons-react";
import { Suspense, memo, useEffect, useMemo, useState } from "react";
import { BlockAction, BlockFrame } from "@/features/rich-content/BlockFrame";
import { chartOfMermaid } from "@/features/rich-content/chart/mermaidChart";
import { BlockFallback, LazyChart } from "@/features/rich-content/lazyBlocks";
import { downloadText, downloadUrl } from "@/features/rich-content/download";
import { fileBaseName } from "@/features/rich-content/table/csv";
import { CodePreview } from "@/ui/CodePreview";
import { CopyIcon } from "@/ui/entryUi";
import { toast } from "@/ui/toast";
import classes from "./diagram.module.css";
import { DiagramCanvas } from "./DiagramCanvas";
import { svgSize, svgToPng } from "./diagramImage";
import { diagramConfig } from "./diagramTheme";
import { keepComparisons, repairFlowchart } from "./mermaidRepair";

let nextId = 0;
/** The tallest a diagram gets in the conversation; the large view shows it in full. */
const MAX_HEIGHT = 520;
/** A long chain of steps may be taller, as far as its text needs to stay readable: the page scrolls past it. */
const TALLEST = 960;
/** Below this share of its drawn size the text of a diagram is hard to read. */
const READABLE = 0.7;

/** About the width of an answer: what a diagram has to fit in to be read without zooming. */
const COLUMN = 720;
const LEFT_TO_RIGHT = /^(\s*(?:flowchart|graph)\s+)(?:LR|RL)\b/m;

/** The height a diagram may take: the usual one, or more for one that would be too small to read in it. */
function heightFor(svg: string): number {
  const size = svgSize(svg);
  return size ? Math.min(TALLEST, Math.max(MAX_HEIGHT, size.height * READABLE)) : MAX_HEIGHT;
}

/** How much of its drawn size a diagram keeps when it is fitted in the conversation. */
function fitOf(svg: string): number {
  const size = svgSize(svg);
  return size ? Math.min(1, COLUMN / size.width, MAX_HEIGHT / size.height) : 1;
}

/**
 * Draws mermaid source as SVG. The library is large, so it loads with the first diagram.
 * Source that mermaid refuses is tried again as `repairFlowchart` rewrites it (a model
 * often writes a label the grammar rejects); in valid source `keepComparisons` saves the
 * ">" of a label. A left-to-right flowchart too wide to read in
 * the conversation is also drawn top to bottom, and the one that stays larger is kept.
 */
async function drawDiagram(source: string, dark: boolean): Promise<string> {
  const { default: mermaid } = await import("mermaid");
  mermaid.initialize(diagramConfig(dark));
  const valid = await mermaid.parse(source, { suppressErrors: true });
  const rewritten = valid ? keepComparisons(source) : repairFlowchart(source);
  // Without a rewrite that parses, the source is drawn as it is: its own error is the one to show.
  const code = rewritten && (await mermaid.parse(rewritten, { suppressErrors: true })) ? rewritten : source;
  const { svg } = await mermaid.render(`rich-diagram-${nextId++}`, code);
  if (fitOf(svg) >= READABLE || !LEFT_TO_RIGHT.test(code)) return svg;
  try {
    const turned = (await mermaid.render(`rich-diagram-${nextId++}`, code.replace(LEFT_TO_RIGHT, "$1TB"))).svg;
    return fitOf(turned) > fitOf(svg) ? turned : svg;
  } catch {
    return svg;
  }
}

type Drawing = { state: "loading" } | { state: "drawn"; svg: string } | { state: "failed"; message: string };

/**
 * What mermaid source shows. A pie or an xychart is a chart, so it is drawn as one (to
 * point at, with a legend and "Show data"), not as mermaid's still picture; everything
 * else is a diagram.
 */
export const DiagramBlock = memo(function DiagramBlock({ code, title }: { code: string; title?: string }) {
  const chart = useMemo(() => {
    const read = chartOfMermaid(code);
    return read && title ? { ...read, title } : read;
  }, [code, title]);
  if (chart) {
    return (
      <Suspense fallback={<BlockFallback height={280} />}>
        <LazyChart block={chart} />
      </Suspense>
    );
  }
  return <MermaidDiagram code={code} title={title} />;
});

/**
 * A diagram (flowchart, sequence, entity-relationship, Gantt ...) from mermaid source, in
 * the app's own look (`diagramTheme.ts`). It can be moved and zoomed, opened large, and
 * saved as a PNG (for a slide or a document) or an SVG.
 */
const MermaidDiagram = memo(function MermaidDiagram({ code, title }: { code: string; title?: string }) {
  const dark = useComputedColorScheme("light") === "dark";
  const [drawing, setDrawing] = useState<Drawing>({ state: "loading" });
  const [large, setLarge] = useState(false);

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

  const name = fileBaseName(title, "diagram");
  const savePng = (svg: string) => {
    svgToPng(svg, dark ? "#242424" : "#ffffff").then(
      (blob) => {
        const url = URL.createObjectURL(blob);
        downloadUrl(`${name}.png`, url);
        // The browser has started the download by now; the URL only holds the memory.
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      () => toast.error("The picture could not be made", "Download the SVG instead."),
    );
  };

  return (
    <BlockFrame
      title={title}
      actions={
        <>
          <CopyIcon value={code} label="Copy diagram source" />
          {drawing.state === "drawn" && (
            <>
              <BlockAction label="Download PNG" icon={IconPhotoDown} onClick={() => savePng(drawing.svg)} />
              <BlockAction label="Download SVG" icon={IconDownload} onClick={() => downloadText(`${name}.svg`, drawing.svg, "image/svg+xml")} />
              <BlockAction label="Open large" icon={IconArrowsMaximize} onClick={() => setLarge(true)} />
            </>
          )}
        </>
      }
    >
      {drawing.state === "loading" && <BlockFallback />}
      {drawing.state === "drawn" && (
        <>
          <DiagramCanvas svg={drawing.svg} maxHeight={heightFor(drawing.svg)} />
          <Modal opened={large} onClose={() => setLarge(false)} title={title ?? "Diagram"} size="calc(100vw - 96px)" centered>
            <div className={classes.stage}>
              <DiagramCanvas svg={drawing.svg} maxHeight={MAX_HEIGHT} fill wheel grow={2} />
            </div>
          </Modal>
        </>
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
