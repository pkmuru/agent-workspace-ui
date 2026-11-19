import { describe, expect, it } from "vitest";
import { renderWithProviders } from "@/test/render";
import { Markdown, splitMarkdownBlocks } from "./Markdown";

describe("splitMarkdownBlocks", () => {
  it("splits top-level blocks and keeps code fences with blank lines whole", () => {
    const text = "# Title\n\nFirst paragraph.\n\n```py\na = 1\n\nb = 2\n```\n\n- one\n- two\n\n| a | b |\n|---|---|\n| 1 | 2 |\n";
    expect(splitMarkdownBlocks(text)).toEqual([
      "# Title",
      "First paragraph.",
      "```py\na = 1\n\nb = 2\n```",
      "- one\n- two",
      "| a | b |\n|---|---|\n| 1 | 2 |\n",
    ]);
  });

  it("keeps text with reference links or footnotes in one piece", () => {
    const text = "See [the docs][1].\n\nMore text.\n\n[1]: https://example.com\n";
    expect(splitMarkdownBlocks(text)).toEqual([text]);
  });

  it("only changes the last block as text streams in", () => {
    const before = splitMarkdownBlocks("# Title\n\nSome text\n\nAnother para");
    const after = splitMarkdownBlocks("# Title\n\nSome text\n\nAnother paragraph is longer");
    expect(after.slice(0, -1)).toEqual(before.slice(0, -1));
  });
});

describe("Markdown", () => {
  it("renders a code fence as one block, without a nested <pre>", () => {
    const { container } = renderWithProviders(<Markdown text={"```\nline 1\nline 2\n```"} />);
    const pres = container.querySelectorAll("pre");
    expect(pres).toHaveLength(1);
    expect(pres[0].textContent).toBe("line 1\nline 2");
  });

  it("does not load remote images from model output", () => {
    const { container, getByRole } = renderWithProviders(<Markdown text="![chart](https://evil.example/x.png?d=secret)" />);
    expect(container.querySelector("img")).toBeNull();
    expect(getByRole("link", { name: "chart" })).toHaveAttribute("href", "https://evil.example/x.png?d=secret");
  });

  it("renders a long document across blocks", () => {
    const text = Array.from({ length: 50 }, (_, i) => `## Part ${i}\n\nText for part ${i}.`).join("\n\n");
    const { getAllByRole } = renderWithProviders(<Markdown text={text} />);
    expect(getAllByRole("heading", { level: 2 })).toHaveLength(50);
  });
});
