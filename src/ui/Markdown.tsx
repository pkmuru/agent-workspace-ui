import { Anchor, Code, Typography } from "@mantine/core";
import { Lexer } from "marked";
import { type ComponentType, memo, useMemo } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import classes from "./Markdown.module.css";

/** Text of a syntax-tree node (hast), e.g. the source inside a code fence. */
export function textContent(node: unknown): string {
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

/**
 * What a caller adds to plain markdown (the chat's tables, diagrams and charts). Create
 * the object once, outside any component: the blocks are memoised on its identity.
 */
export interface MarkdownExtensions {
  /** Fenced code by language (```mermaid): this component draws it once its fence is closed. */
  fences?: Record<string, ComponentType<{ body: string }>>;
  /** Languages of `fences` that show nothing until closed: their source would flash as code at the end of an answer. */
  quietFences?: readonly string[];
  /** Draws a table in place of the plain one. */
  table?: Components["table"];
}

/**
 * The language and body of a block that is one closed code fence, or null. A fence
 * that is still streaming has no closing line yet: it stays a code block until then.
 */
export function closedFence(block: string): { lang: string; body: string } | null {
  const open = /^ {0,3}(`{3,}|~{3,})[ \t]*([^\s`]*)[^\n]*\n/.exec(block);
  if (!open) return null;
  const rest = block.slice(open[0].length).trimEnd();
  const lastBreak = rest.lastIndexOf("\n");
  const lastLine = rest.slice(lastBreak + 1).trim();
  if (lastLine.length < open[1].length || lastLine !== open[1][0].repeat(lastLine.length)) return null;
  const body = lastBreak < 0 ? "" : rest.slice(0, lastBreak);
  // A closing line inside the body: the block is more than one fence (text rendered whole).
  const fenceChar = open[1][0] === "`" ? "`" : "~";
  if (new RegExp(`^ {0,3}${fenceChar}{${open[1].length},}[ \\t]*$`, "m").test(body)) return null;
  return { lang: open[2], body };
}

/**
 * True for a block that is a fence still streaming in one of these languages. The
 * language itself may still be arriving ("```follo"), so its start is enough then.
 */
export function isOpenFenceOf(block: string, languages: readonly string[]): boolean {
  const open = /^ {0,3}(?:`{3,}|~{3,})[ \t]*([^\s`]*)/.exec(block);
  if (!open) return false;
  return block.includes("\n") ? languages.includes(open[1]) : languages.some((language) => language.startsWith(open[1]));
}

const extendedComponents = new WeakMap<MarkdownExtensions, Components>();

function componentsFor(extensions: MarkdownExtensions | undefined): Components {
  if (!extensions?.table) return components;
  let extended = extendedComponents.get(extensions);
  if (!extended) {
    extended = { ...components, table: extensions.table };
    extendedComponents.set(extensions, extended);
  }
  return extended;
}

const MarkdownBlock = memo(function MarkdownBlock({ text, extensions }: { text: string; extensions?: MarkdownExtensions }) {
  const fence = extensions?.fences ? closedFence(text) : null;
  if (fence && extensions?.fences && Object.hasOwn(extensions.fences, fence.lang)) {
    const Fence = extensions.fences[fence.lang];
    return <Fence body={fence.body} />;
  }
  if (!fence && extensions?.quietFences && isOpenFenceOf(text, extensions.quietFences)) return null;
  return (
    <ReactMarkdown remarkPlugins={remarkPlugins} components={componentsFor(extensions)}>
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
export const Markdown = memo(function Markdown({ text, extensions }: { text: string; extensions?: MarkdownExtensions }) {
  const blocks = useMemo(() => splitMarkdownBlocks(text), [text]);
  return (
    <Typography fz="sm" className={classes.markdown} style={{ wordBreak: "break-word" }}>
      {blocks.map((block, index) => (
        // Index keys are right here: blocks only ever change at the end.
        <MarkdownBlock key={index} text={block} extensions={extensions} />
      ))}
    </Typography>
  );
});
