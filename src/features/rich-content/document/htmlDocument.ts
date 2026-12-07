/**
 * An HTML document an agent writes in its answer (a ```html fence): what its card shows,
 * and the page the preview shows in a sandboxed iframe.
 */

/** A ```html fence that holds a whole page, not a snippet: a doctype, `<html>` or `<body>`. */
const DOCUMENT = /<!doctype\s+html|<html[\s>]|<body[\s>]/i;

export function isHtmlDocument(source: string): boolean {
  return DOCUMENT.test(source);
}

/**
 * A fence still streaming that is, or may still become, a document: it says so already,
 * or what has arrived is the start of `<!DOCTYPE html` or `<html`.
 */
export function mayBeHtmlDocument(partial: string): boolean {
  if (isHtmlDocument(partial)) return true;
  const start = partial.trimStart().toLowerCase();
  return "<!doctype html".startsWith(start) || "<html".startsWith(start);
}

function clean(text: string | null | undefined): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}

function shorten(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

/** "4.2 KB" */
function byteSize(source: string): string {
  const bytes = new TextEncoder().encode(source).length;
  if (bytes < 1024) return `${bytes} bytes`;
  const kb = bytes / 1024;
  return kb < 1024 ? `${kb.toFixed(1)} KB` : `${(kb / 1024).toFixed(1)} MB`;
}

export interface DocumentInfo {
  /** `<title>`, else the first `h1` or `h2`, else "HTML document". */
  title: string;
  /** The meta description, else the first paragraph with text; may be empty. */
  excerpt: string;
  size: string;
  lines: number;
}

/** What the card says about a document. Parsed without running or loading anything. */
export function documentInfo(source: string): DocumentInfo {
  const doc = new DOMParser().parseFromString(source, "text/html");
  const title = clean(doc.title) || clean(doc.querySelector("h1, h2")?.textContent) || "HTML document";
  const description = [...doc.querySelectorAll("meta[name]")].find((meta) => meta.getAttribute("name")?.toLowerCase() === "description");
  const paragraph = [...doc.querySelectorAll("p")].map((p) => clean(p.textContent)).find(Boolean);
  return {
    title: shorten(title, 120),
    excerpt: shorten(clean(description?.getAttribute("content")) || paragraph || "", 240),
    size: byteSize(source),
    lines: source.split("\n").length,
  };
}

/** The title while the document streams: read with a pattern, not a parser, as it runs on every update. */
export function draftTitle(partial: string): string | null {
  const title = /<title[^>]*>([^<]*)<\/title>/i.exec(partial) ?? /<h[12][^>]*>([^<]*)</i.exec(partial);
  return clean(title?.[1]) || null;
}

/** Nothing outside the document: no request, script, plugin or form. Inline styles and `data:` images and fonts only. */
const POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'";

/** Comes before the document's own styles, so they win: only a page without styles needs it. */
const BASE_STYLE =
  ":root{color-scheme:light}body{margin:24px;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;line-height:1.5;color:#1f2937;background:#fff}img{max-width:100%}";

/**
 * Elements removed before the preview: scripts would not run anyway; a `<meta http-equiv>`
 * would undo our policy (and a `refresh` navigates the frame, which can carry data in its
 * URL); a `<base>`, a stylesheet link or an embedded frame would load from elsewhere.
 */
const REMOVED = "script, base, link, meta[http-equiv], iframe, frame, frameset, object, embed";

/** Links that may open: on the web, mail or phone. Others (`javascript:`, `data:`, `file:`) lose their target. */
const LINK = /^(https?:|mailto:|tel:)/i;

/**
 * The document as the preview's iframe shows it (`srcdoc`): our content security policy
 * first in `<head>`, nothing that loads or runs, and links that open in a new tab (a link
 * to a part of the page still scrolls to it). The iframe is sandboxed as well.
 */
export function prepareForPreview(source: string): string {
  const doc = new DOMParser().parseFromString(source, "text/html");
  for (const element of doc.querySelectorAll(REMOVED)) element.remove();
  // The document's own referrer policy would replace ours.
  for (const meta of doc.querySelectorAll("meta[name]")) {
    if (meta.getAttribute("name")?.toLowerCase() === "referrer") meta.remove();
  }
  for (const link of doc.querySelectorAll("a[href], area[href]")) {
    const href = (link.getAttribute("href") ?? "").trim();
    if (href.startsWith("#")) continue;
    if (LINK.test(href)) {
      link.setAttribute("target", "_blank");
      link.setAttribute("rel", "noopener noreferrer");
    } else {
      link.removeAttribute("href");
    }
  }
  const policy = doc.createElement("meta");
  policy.setAttribute("http-equiv", "Content-Security-Policy");
  policy.setAttribute("content", POLICY);
  const referrer = doc.createElement("meta");
  referrer.setAttribute("name", "referrer");
  referrer.setAttribute("content", "no-referrer");
  const style = doc.createElement("style");
  style.textContent = BASE_STYLE;
  doc.head.prepend(policy, referrer, style);
  return `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`;
}
