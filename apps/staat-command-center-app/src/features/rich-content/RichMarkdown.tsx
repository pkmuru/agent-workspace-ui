import { memo } from "react";
import { ChartFence } from "@/features/rich-content/chart/ChartFence";
import { MermaidFence } from "@/features/rich-content/diagram/DiagramBlock";
import { HtmlDraft, HtmlFence } from "@/features/rich-content/document/DocumentCard";
import { FollowUpsFence } from "@/features/rich-content/followups/FollowUps";
import { MarkdownTable } from "@/features/rich-content/table/MarkdownTable";
import { Markdown, type MarkdownExtensions } from "@/ui/Markdown";

// Created once: Markdown is memoised on this object's identity.
const EXTENSIONS: MarkdownExtensions = {
  fences: { mermaid: MermaidFence, chart: ChartFence, followups: FollowUpsFence, html: HtmlFence },
  quietFences: ["followups"],
  streamingFences: { html: HtmlDraft },
  table: MarkdownTable,
};

/**
 * An agent's answer: markdown, where a table can be sorted and exported, a ```mermaid
 * fence is a diagram, a ```chart fence is a chart, a ```html page is a card that opens it
 * (see `DocumentPreviewContext`) and a ```followups fence is buttons for what to ask next
 * (see `FollowUpContext`).
 */
export const RichMarkdown = memo(function RichMarkdown({ text }: { text: string }) {
  return <Markdown text={text} extensions={EXTENSIONS} />;
});
