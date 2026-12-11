import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Markdown, type MarkdownExtensions, closedFence, isOpenFenceOf, openFence } from "./Markdown";

describe("closedFence", () => {
  it("reads the language and body of a closed fence", () => {
    expect(closedFence("```mermaid\nflowchart LR\n  A --> B\n```\n")).toEqual({ lang: "mermaid", body: "flowchart LR\n  A --> B" });
    expect(closedFence("~~~~chart\n{}\n~~~~")).toEqual({ lang: "chart", body: "{}" });
    expect(closedFence("```\n```")).toEqual({ lang: "", body: "" });
  });

  it("is null while the fence is still open, and for other text", () => {
    expect(closedFence("```mermaid\nflowchart LR\n  A --> B")).toBeNull();
    expect(closedFence("```mermaid\n")).toBeNull();
    expect(closedFence("````mermaid\nA\n```")).toBeNull();
    expect(closedFence("A paragraph.")).toBeNull();
  });

  it("is null for text that is more than one fence", () => {
    expect(closedFence("```mermaid\nA\n```\n\n[ref]: https://example.com\n\n```\ncode\n```")).toBeNull();
  });
});

describe("isOpenFenceOf", () => {
  it("is true for a fence of one of the languages, also while its language is still arriving", () => {
    expect(isOpenFenceOf("```followups\nShow it by", ["followups"])).toBe(true);
    expect(isOpenFenceOf("```follo", ["followups"])).toBe(true);
    expect(isOpenFenceOf("```", ["followups"])).toBe(true);
  });

  it("is false for another language and for text that is no fence", () => {
    expect(isOpenFenceOf("```python\nprint(1)", ["followups"])).toBe(false);
    expect(isOpenFenceOf("```py", ["followups"])).toBe(false);
    expect(isOpenFenceOf("```follo\nx", ["followups"])).toBe(false);
    expect(isOpenFenceOf("Follow up with", ["followups"])).toBe(false);
  });
});

describe("openFence", () => {
  it("reads the language and the body so far of a fence still streaming", () => {
    expect(openFence("```html\n<!DOCTYPE html>\n<ht")).toEqual({ lang: "html", body: "<!DOCTYPE html>\n<ht" });
    expect(openFence("~~~html\n")).toEqual({ lang: "html", body: "" });
  });

  it("is null before the language line is complete, once the fence is closed, and for other text", () => {
    expect(openFence("```htm")).toBeNull();
    expect(openFence("```html\n<p>Hi</p>\n```")).toBeNull();
    expect(openFence("```html\n<p>Hi</p>\n```\n\n[1]: https://example.com")).toBeNull();
    expect(openFence("A paragraph.")).toBeNull();
  });
});

const EXTENSIONS: MarkdownExtensions = {
  fences: {
    mermaid: ({ body }) => <div data-testid="diagram">{body}</div>,
    followups: ({ body }) => <div data-testid="followups">{body}</div>,
    html: ({ body }) => <div data-testid="document">{body}</div>,
  },
  quietFences: ["followups"],
  streamingFences: { html: ({ body }) => <div data-testid="writing">{body}</div> },
  table: ({ children }) => <table data-testid="rich-table">{children}</table>,
};

const show = (text: string, extensions?: MarkdownExtensions) =>
  render(
    <MantineProvider>
      <Markdown text={text} extensions={extensions} />
    </MantineProvider>,
  );

describe("Markdown extensions", () => {
  const answer = "Here it is:\n\n```mermaid\nflowchart LR\n```\n\n| a | b |\n|---|---|\n| 1 | 2 |\n";

  it("gives a closed fence of a known language to its component, and a table to the table component", () => {
    show(answer, EXTENSIONS);
    expect(screen.getByTestId("diagram")).toHaveTextContent("flowchart LR");
    expect(screen.getByTestId("rich-table")).toHaveTextContent("1");
    expect(screen.getByText("Here it is:")).toBeInTheDocument();
  });

  it("keeps a fence that is still streaming as code", () => {
    show("```mermaid\nflowchart LR\n  A -->", EXTENSIONS);
    expect(screen.queryByTestId("diagram")).not.toBeInTheDocument();
    expect(screen.getByText(/flowchart LR/).tagName).toBe("PRE");
  });

  it("draws a fence that sits in a list item, once it is closed", () => {
    const { rerender } = show("1. The flow:\n   ```mermaid\n   flowchart LR\n     A -->", EXTENSIONS);
    expect(screen.queryByTestId("diagram")).not.toBeInTheDocument();
    rerender(
      <MantineProvider>
        <Markdown text={"1. The flow:\n   ```mermaid\n   flowchart LR\n     A --> B\n   ```\n2. Next"} extensions={EXTENSIONS} />
      </MantineProvider>,
    );
    expect(screen.getByTestId("diagram")).toHaveTextContent("flowchart LR A --> B");
    expect(screen.getByText("Next")).toBeInTheDocument();
  });

  it("draws a fence in an answer that is rendered whole (it has a reference definition)", () => {
    show("See [the guide][1].\n\n```Mermaid\nflowchart LR\n```\n\n```python\nprint(1)\n```\n\n[1]: https://example.com\n", EXTENSIONS);
    expect(screen.getByTestId("diagram")).toHaveTextContent("flowchart LR");
    expect(screen.getByText("print(1)").tagName).toBe("PRE");
  });

  it("shows nothing of a quiet fence until it is closed", () => {
    const { rerender } = show("Done.\n\n```followups\nShow it by reg", EXTENSIONS);
    expect(screen.getByText("Done.")).toBeInTheDocument();
    expect(screen.queryByText(/Show it by reg/)).not.toBeInTheDocument();
    rerender(
      <MantineProvider>
        <Markdown text={"Done.\n\n```followups\nShow it by region\n```"} extensions={EXTENSIONS} />
      </MantineProvider>,
    );
    expect(screen.getByTestId("followups")).toHaveTextContent("Show it by region");
  });

  it("shows the streaming component of a fence while it streams, then its fence component", () => {
    const { rerender } = show("Here it is:\n\n```HTML\n<!DOCTYPE html>\n<p>Hi", EXTENSIONS);
    expect(screen.getByTestId("writing")).toHaveTextContent("<!DOCTYPE html> <p>Hi");
    expect(screen.queryByTestId("document")).not.toBeInTheDocument();
    rerender(
      <MantineProvider>
        <Markdown text={"Here it is:\n\n```HTML\n<!DOCTYPE html>\n<p>Hi</p>\n```"} extensions={EXTENSIONS} />
      </MantineProvider>,
    );
    expect(screen.queryByTestId("writing")).not.toBeInTheDocument();
    expect(screen.getByTestId("document")).toHaveTextContent("<!DOCTYPE html> <p>Hi</p>");
  });

  it("keeps a fence of another language, or one named like an object method, as code", () => {
    show("```python\nprint(1)\n```\n\n```constructor\nx\n```", EXTENSIONS);
    expect(screen.queryByTestId("diagram")).not.toBeInTheDocument();
    expect(screen.getByText("print(1)").tagName).toBe("PRE");
    expect(screen.getByText("x").tagName).toBe("PRE");
  });

  it("renders plain markdown without extensions", () => {
    show(answer);
    expect(screen.queryByTestId("diagram")).not.toBeInTheDocument();
    expect(screen.queryByTestId("rich-table")).not.toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
  });
});
