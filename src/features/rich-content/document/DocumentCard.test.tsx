import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { HtmlDraft, HtmlFence } from "./DocumentCard";
import { type DocumentPreview, DocumentPreviewContext } from "./documentPreview";

const PAGE = "<!DOCTYPE html>\n<html><head><title>Risk view</title></head><body><p>Diversify.</p></body></html>";

const show = (ui: ReactNode, preview: DocumentPreview | null = null) =>
  render(
    <MantineProvider>
      <DocumentPreviewContext.Provider value={preview}>{ui}</DocumentPreviewContext.Provider>
    </MantineProvider>,
  );

describe("an HTML document in an answer", () => {
  it("is a card with its title and first lines that opens it in the chat's panel", () => {
    const open = vi.fn();
    show(<HtmlFence body={PAGE} />, { open, shown: null, writing: false });
    expect(screen.getByText("Diversify.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Open the document Risk view" }));
    expect(open).toHaveBeenCalledWith({ source: PAGE, title: "Risk view" });
  });

  it("marks the card of the document on show", () => {
    show(<HtmlFence body={PAGE} />, { open: vi.fn(), shown: PAGE, writing: false });
    expect(screen.getByRole("button", { name: "Open the document Risk view" })).toHaveAttribute("data-shown");
    expect(screen.getByText("Showing")).toBeInTheDocument();
  });

  it("opens in a dialog where there is no chat (a skill's preview), in a sandboxed frame", async () => {
    show(<HtmlFence body={PAGE} />);
    fireEvent.click(screen.getByRole("button", { name: "Open the document Risk view" }));
    const frame = await screen.findByTitle("Risk view");
    expect(frame.tagName).toBe("IFRAME");
    expect(frame.getAttribute("sandbox")).toBe("allow-popups allow-popups-to-escape-sandbox");
    expect(frame.getAttribute("srcdoc")).toContain("Content-Security-Policy");
  });

  it("keeps a snippet as code", () => {
    show(<HtmlFence body={'<button class="primary">Save</button>'} />, { open: vi.fn(), shown: null, writing: false });
    expect(screen.getByText('<button class="primary">Save</button>').tagName).toBe("PRE");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("says it is being written while it streams", () => {
    show(<HtmlDraft body={"<!DOCTYPE html>\n<html><head><title>Risk view</title>"} />, { open: vi.fn(), shown: null, writing: true });
    expect(screen.getByText("Risk view")).toBeInTheDocument();
    expect(screen.getByText("Writing the document…")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("is an unfinished document that can still be opened when the answer ended without its closing fence", () => {
    const open = vi.fn();
    const partial = "<!DOCTYPE html>\n<html><head><title>Risk view</title></head><body><p>Diversi";
    show(<HtmlDraft body={partial} />, { open, shown: null, writing: false });
    expect(screen.getByText("Unfinished")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Open the document Risk view" }));
    expect(open).toHaveBeenCalledWith({ source: partial, title: "Risk view" });
  });
});
