import { describe, expect, it } from "vitest";
import { documentInfo, draftTitle, isHtmlDocument, mayBeHtmlDocument, prepareForPreview } from "./htmlDocument";

const PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>CIO Perspective: Managing Portfolio Risk</title>
  <style>body { color: #1f2937; }</style>
</head>
<body>
  <h1>CIO perspective</h1>
  <p>CIO recommends a <strong>diversified, disciplined approach</strong>
     rather than concentrated market bets.</p>
</body>
</html>`;

describe("which html is a document", () => {
  it("is a whole page, not a snippet", () => {
    expect(isHtmlDocument(PAGE)).toBe(true);
    expect(isHtmlDocument("<html><p>Hi</p></html>")).toBe(true);
    expect(isHtmlDocument("<body>\n<p>Hi</p>\n</body>")).toBe(true);
    expect(isHtmlDocument('<button class="primary">Save</button>')).toBe(false);
  });

  it("may still become one while it streams", () => {
    expect(mayBeHtmlDocument("")).toBe(true);
    expect(mayBeHtmlDocument("<!DOC")).toBe(true);
    expect(mayBeHtmlDocument("<!DOCTYPE html>\n<ht")).toBe(true);
    expect(mayBeHtmlDocument("<div>")).toBe(false);
  });
});

describe("what the card says", () => {
  it("names the document by its title and quotes its first paragraph", () => {
    const info = documentInfo(PAGE);
    expect(info.title).toBe("CIO Perspective: Managing Portfolio Risk");
    expect(info.excerpt).toBe("CIO recommends a diversified, disciplined approach rather than concentrated market bets.");
    expect(info.lines).toBe(13);
    expect(info.size).toMatch(/^\d+ bytes$/);
  });

  it("falls back to the first heading, the meta description and a plain name", () => {
    const info = documentInfo('<html><head><meta name="Description" content="Q4 view"></head><body><h2>Outlook</h2><p>Text</p></body></html>');
    expect(info.title).toBe("Outlook");
    expect(info.excerpt).toBe("Q4 view");
    expect(documentInfo("<html><body></body></html>")).toMatchObject({ title: "HTML document", excerpt: "" });
  });

  it("reads the title of a document still streaming", () => {
    expect(draftTitle("<!DOCTYPE html>\n<head><title>Risk  view</title>")).toBe("Risk view");
    expect(draftTitle("<body><h1>Outlook</h1>")).toBe("Outlook");
    expect(draftTitle("<!DOCTYPE html>\n<head><title>Ri")).toBeNull();
  });
});

describe("the page the preview shows", () => {
  const parse = (html: string) => new DOMParser().parseFromString(html, "text/html");

  it("puts our policy first, before anything of the document's own, and keeps its styles after ours", () => {
    const prepared = prepareForPreview(PAGE);
    expect(prepared.startsWith("<!DOCTYPE html>\n<html")).toBe(true);
    const head = parse(prepared).head;
    expect(head.firstElementChild?.getAttribute("http-equiv")).toBe("Content-Security-Policy");
    expect(head.firstElementChild?.getAttribute("content")).toContain("default-src 'none'");
    const styles = [...head.querySelectorAll("style")].map((s) => s.textContent);
    expect(styles).toHaveLength(2);
    expect(styles[1]).toBe("body { color: #1f2937; }");
    expect(parse(prepared).title).toBe("CIO Perspective: Managing Portfolio Risk");
  });

  it("removes what runs, loads or navigates", () => {
    const doc = parse(
      prepareForPreview(`<html><head>
        <meta http-equiv="refresh" content="0;url=https://example.com/?q=secret">
        <meta name="referrer" content="unsafe-url">
        <base href="https://example.com/">
        <link rel="stylesheet" href="https://example.com/a.css">
        <script>alert(1)</script>
      </head><body><p>Hi</p><iframe src="https://example.com"></iframe><object data="x.swf"></object></body></html>`),
    );
    expect(doc.querySelectorAll("script, base, link, iframe, object, meta[http-equiv=refresh]")).toHaveLength(0);
    expect([...doc.querySelectorAll("meta[name=referrer]")].map((m) => m.getAttribute("content"))).toEqual(["no-referrer"]);
    expect(doc.querySelectorAll("meta[http-equiv]")).toHaveLength(1);
    expect(doc.body.textContent).toContain("Hi");
  });

  it("opens web links in a new tab, keeps links within the page and drops other kinds", () => {
    const doc = parse(
      prepareForPreview('<body><a href="https://ubs.com">web</a><a href="#risks">part</a><a href="javascript:alert(1)">script</a></body>'),
    );
    const [web, part, script] = [...doc.querySelectorAll("a")];
    expect(web.getAttribute("target")).toBe("_blank");
    expect(web.getAttribute("rel")).toBe("noopener noreferrer");
    expect(part.getAttribute("target")).toBeNull();
    expect(part.getAttribute("href")).toBe("#risks");
    expect(script.hasAttribute("href")).toBe(false);
  });
});
