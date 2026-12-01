import { Anchor, Code, Typography } from "@mantine/core";
import { Lexer } from "marked";
import { memo, useMemo } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import classes from "./Markdown.module.css";

/** Text of a syntax-tree node (hast), e.g. the source inside a code fence. */
function textContent(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const n = node as { type?: string; value?: unknown; children?: unknown[] };
  if (n.type === "text" && typeof n.value === "string") return n.value;
  return Array.isArray(n.children) ? n.children.map(textContent).join("") : "";
}

// Created once: new plugin/component objects on every render make react-markdown
// rebuild its pipeline and React remount the overridden elements.
const remarkPlugins = [remarkGfm];
const components: Components = {
  a: ({ href, children }) => (
    <Anchor href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </Anchor>
  ),
  // Fenced code: one block element with the raw text (react-markdown wraps it in <pre><code>).
  pre: ({ node }) => <Code block>{textContent(node?.children[0]).replace(/\n$/, "")}</Code>,
  code: ({ children }) => <Code>{children}</Code>,
  // Never load remote images from model output: an injected image URL can carry
  // conversation data to another server. Show them as links instead.
  img: ({ src, alt }) => (
    <Anchor href={typeof src === "string" ? src : undefined} target="_blank" rel="noopener noreferrer">
      {alt || "image"}
    </Anchor>
  ),
};

const MarkdownBlock = memo(function MarkdownBlock({ text }: { text: string }) {
  return (
    <ReactMarkdown remarkPlugins={remarkPlugins} components={components}>
      {text}
    </ReactMarkdown>
  );
});

/** Reference definitions and footnotes link across blocks, so such text is rendered whole. */
const CROSS_BLOCK = /^ {0,3}\[[^\]]+\]:/m;

/**
 * Top-level blocks (paragraphs, lists, tables, code fences ...). While a reply streams
 * only its last block changes, so only that block is parsed and rendered again.
 */
export function splitMarkdownBlocks(text: string): string[] {
  if (CROSS_BLOCK.test(text)) return [text];
  try {
    return Lexer.lex(text, { gfm: true })
      .filter((token) => token.type !== "space")
      .map((token) => token.raw);
  } catch {
    return [text];
  }
}

/** Markdown text (assistant replies, skill previews). Raw HTML in the markdown is not rendered (react-markdown default). */
export const Markdown = memo(function Markdown({ text }: { text: string }) {
  const blocks = useMemo(() => splitMarkdownBlocks(text), [text]);
  return (
    <Typography fz="sm" className={classes.markdown} style={{ wordBreak: "break-word" }}>
      {blocks.map((block, index) => (
        // Index keys are right here: blocks only ever change at the end.
        <MarkdownBlock key={index} text={block} />
      ))}
    </Typography>
  );
});
