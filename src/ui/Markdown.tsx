import { Anchor, Code, Typography } from "@mantine/core";
import { Lexer } from "marked";
import { type ComponentType, createContext, memo, useContext, useMemo } from "react";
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

/** The fence components of the block being rendered and the block's source: what a fence inside other markdown needs. */
const BlockContext = createContext<{ text: string; fences: Record<string, ComponentType<{ body: string }>> } | null>(null);

type CodeNode = Parameters<Extract<Components["pre"], (...args: never[]) => unknown>>[0]["node"];

/**
 * The component for a fence that is not a block of its own: one inside a list item or a
 * quote, or in text that is rendered whole. Null for a language without a component and
 * for a fence that is still streaming (its source does not end in a closing line yet).
 */
function innerFence(block: { text: string; fences: Record<string, ComponentType<{ body: string }>> }, node: CodeNode) {
  const code = node?.children[0];
  const names = code?.type === "element" ? code.properties.className : undefined;
  const language = (Array.isArray(names) ? names : []).map(String).find((name) => name.startsWith("language-"));
  const lang = language?.slice("language-".length).toLowerCase();
  if (lang === undefined || !Object.hasOwn(block.fences, lang)) return null;
  const start = node?.position?.start.offset;
  const end = node?.position?.end.offset;
  if (start === undefined || end === undefined) return null;
  const lines = block.text.slice(start, end).trimEnd().split("\n");
  const open = /^(`{3,}|~{3,})/.exec(lines[0]);
  // The last line, without the indent or quote marks of what it sits in.
  const last = lines[lines.length - 1].replace(/^[ \t>]*/, "").trimEnd();
  const closed = open !== null && lines.length > 1 && last.length >= open[1].length && last === open[1][0].repeat(last.length);
  return closed ? block.fences[lang] : null;
}

/** Fenced code: one block element with the raw text, or what its language draws (a diagram, a chart). */
function Pre({ node }: { node?: CodeNode }) {
  const block = useContext(BlockContext);
  const body = textContent(node?.children[0]).replace(/\n$/, "");
  const Fence = block ? innerFence(block, node) : null;
  return Fence ? <Fence body={body} /> : <Code block>{body}</Code>;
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
  // react-markdown wraps fenced code in <pre><code>.
  pre: Pre,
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
  /** Fenced code by language, while it streams: this component shows in place of the code until the fence is closed. */
  streamingFences?: Record<string, ComponentType<{ body: string }>>;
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

/**
 * The language and the body so far of a block that is one fence still streaming: its
 * language line is complete and its closing line not there yet. Null for anything else.
 */
export function openFence(block: string): { lang: string; body: string } | null {
  const open = /^ {0,3}(`{3,}|~{3,})[ \t]*([^\s`]*)[^\n]*\n/.exec(block);
  if (!open) return null;
  const body = block.slice(open[0].length);
  // A closing line: the fence is closed, or the block is more than one fence (text rendered whole).
  const fenceChar = open[1][0] === "`" ? "`" : "~";
  if (new RegExp(`^ {0,3}${fenceChar}{${open[1].length},}[ \\t]*$`, "m").test(body)) return null;
  return { lang: open[2], body };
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
  const fences = extensions?.fences;
  const inner = useMemo(() => (fences ? { text, fences } : null), [text, fences]);
  const fence = fences ? closedFence(text) : null;
  // Models also write "Mermaid".
  const lang = fence?.lang.toLowerCase();
  if (fences && fence && lang !== undefined && Object.hasOwn(fences, lang)) {
    const Fence = fences[lang];
    return <Fence body={fence.body} />;
  }
  if (!fence && extensions?.quietFences && isOpenFenceOf(text, extensions.quietFences)) return null;
  const streamingFences = extensions?.streamingFences;
  const streaming = !fence && streamingFences ? openFence(text) : null;
  const streamingLang = streaming?.lang.toLowerCase();
  if (streamingFences && streaming && streamingLang !== undefined && Object.hasOwn(streamingFences, streamingLang)) {
    const Streaming = streamingFences[streamingLang];
    return <Streaming body={streaming.body} />;
  }
  return (
    // A fence deeper in this block (in a list item, or in text rendered whole) finds its component through the context.
    <BlockContext.Provider value={inner}>
      <ReactMarkdown remarkPlugins={remarkPlugins} components={componentsFor(extensions)}>
        {text}
      </ReactMarkdown>
    </BlockContext.Provider>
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
