import { ActionIcon, Box, Code, Group, ScrollArea, SegmentedControl, Text, Tooltip } from "@mantine/core";
import { IconArrowLeft, IconArrowsMaximize, IconArrowsMinimize, IconBrowser, IconDownload, IconX } from "@tabler/icons-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { downloadText } from "@/features/rich-content/download";
import { fileBaseName } from "@/features/rich-content/table/csv";
import { CopyIcon } from "@/ui/entryUi";
import type { HtmlDocument } from "./documentPreview";
import { prepareForPreview } from "./htmlDocument";
import classes from "./document.module.css";

type Tab = "preview" | "code";

const TABS = [
  { label: "Preview", value: "preview" },
  { label: "Code", value: "code" },
];

/**
 * An HTML document of an answer: the page in a sandboxed iframe, or its source. The frame
 * runs no script and loads nothing (see `prepareForPreview`), and has an origin of its own,
 * so the page cannot reach the app or the sign-in.
 */
export function DocumentPanel({ doc, onClose, back = false, maximised, onToggleMaximised }: {
  doc: HtmlDocument;
  onClose: () => void;
  /** The panel covers the conversation: an arrow back to it in place of the close button. */
  back?: boolean;
  maximised?: boolean;
  /** Given where the panel shares the width with the conversation. */
  onToggleMaximised?: () => void;
}) {
  const [tab, setTab] = useState<Tab>("preview");
  const srcDoc = useMemo(() => prepareForPreview(doc.source), [doc.source]);
  const root = useRef<HTMLDivElement>(null);

  // Keyboard and screen-reader users land on the document they opened.
  useEffect(() => {
    root.current?.focus();
  }, [doc.source]);

  return (
    <div ref={root} tabIndex={-1} role="region" aria-label={`Document: ${doc.title}`} className={classes.panel}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        onClose();
      }}>
      <Group className={classes.panelHeader} px="sm" py={8} gap="xs" wrap="nowrap" justify="space-between">
        <Group gap={6} wrap="nowrap" style={{ minWidth: 0 }}>
          {back && (
            <Tooltip label="Back to the chat">
              <ActionIcon variant="subtle" color="gray" onClick={onClose} aria-label="Back to the chat">
                <IconArrowLeft size={18} />
              </ActionIcon>
            </Tooltip>
          )}
          <IconBrowser size={18} stroke={1.5} style={{ flexShrink: 0, color: "var(--mantine-color-red-6)" }} aria-hidden />
          <Text size="sm" fw={600} truncate>
            {doc.title}
          </Text>
        </Group>
        <Group gap={4} wrap="nowrap" style={{ flexShrink: 0 }}>
          <SegmentedControl size="xs" data={TABS} value={tab} onChange={(value) => setTab(value as Tab)} aria-label="Show" mr={4} />
          <CopyIcon value={doc.source} label="Copy the HTML" />
          <Tooltip label="Download as .html">
            <ActionIcon variant="subtle" color="gray" size="sm" aria-label="Download as .html"
              onClick={() => downloadText(`${fileBaseName(doc.title, "document")}.html`, doc.source, "text/html;charset=utf-8")}>
              <IconDownload size={14} />
            </ActionIcon>
          </Tooltip>
          {onToggleMaximised && (
            <Tooltip label={maximised ? "Show the chat beside it" : "Use the whole width"}>
              <ActionIcon variant="subtle" color="gray" onClick={onToggleMaximised} aria-label={maximised ? "Show the chat beside it" : "Use the whole width"}>
                {maximised ? <IconArrowsMinimize size={18} /> : <IconArrowsMaximize size={18} />}
              </ActionIcon>
            </Tooltip>
          )}
          {!back && (
            <Tooltip label="Close the document">
              <ActionIcon variant="subtle" color="gray" onClick={onClose} aria-label="Close the document">
                <IconX size={18} />
              </ActionIcon>
            </Tooltip>
          )}
        </Group>
      </Group>
      {/* Both stay mounted, so the page keeps its scroll position while the code is shown. */}
      <Box className={classes.panelBody}>
        <iframe className={classes.frame} title={doc.title} srcDoc={srcDoc}
          sandbox="allow-popups allow-popups-to-escape-sandbox"
          style={{ display: tab === "preview" ? undefined : "none" }} />
        <ScrollArea h="100%" style={{ display: tab === "code" ? undefined : "none" }}>
          <Code block className={classes.code}>
            {doc.source}
          </Code>
        </ScrollArea>
      </Box>
    </div>
  );
}
