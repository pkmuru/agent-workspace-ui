import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FileBlock as FileBlockData } from "@/features/rich-content/blockSchema";
import { downloadBlob } from "@/features/rich-content/download";
import { FileBlock, downloadName } from "./FileBlock";

vi.mock("@/auth/AuthContext", () => ({ useAuth: () => ({ getApiToken: async () => "api-token" }) }));
vi.mock("@/features/rich-content/download", () => ({ downloadBlob: vi.fn() }));

const deck: FileBlockData = {
  type: "file",
  id: "0b6f2c1e-8d4a-4f7e-9c3b-2a1d5e6f7a8b",
  name: "Q3 review.pptx",
  mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  size: 86016,
  summary: "7 slides",
};

function stubFetch(response: Response) {
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => response);
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

const show = (block: FileBlockData = deck) =>
  render(
    <MantineProvider>
      <FileBlock block={block} />
    </MantineProvider>,
  );

afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(downloadBlob).mockClear();
});

describe("a file a tool made", () => {
  it("shows its name, kind, contents and size", () => {
    show();
    expect(screen.getByText("Q3 review.pptx")).toBeInTheDocument();
    expect(screen.getByText("PowerPoint presentation · 7 slides · 84 KB")).toBeInTheDocument();
    expect(screen.getByText("Opens in PowerPoint from your browser's downloads.")).toBeInTheDocument();
  });

  it("downloads it from our API with the user's token", async () => {
    const fetch = stubFetch(new Response(new Blob(["PK"]), { status: 200 }));
    show();
    fireEvent.click(screen.getByRole("button", { name: "Download Q3 review.pptx" }));
    expect(await screen.findByText("Downloaded. Open it in PowerPoint from your browser's downloads.")).toBeInTheDocument();
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe(`http://localhost:8000/api/files/${deck.id}`);
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer api-token");
    expect(downloadBlob).toHaveBeenCalledWith("Q3 review.pptx", expect.any(Blob));
  });

  it("says when the file is gone", async () => {
    stubFetch(new Response(JSON.stringify({ detail: "File not found." }), { status: 404, headers: { "Content-Type": "application/json" } }));
    show();
    fireEvent.click(screen.getByRole("button", { name: "Download Q3 review.pptx" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("This file has expired or is not yours. Ask the agent to create it again.");
    expect(downloadBlob).not.toHaveBeenCalled();
  });

  it("saves it under its type's extension", () => {
    expect(downloadName({ ...deck, name: "Q3 review" })).toBe("Q3 review.pptx");
    expect(downloadName({ ...deck, name: "Q3 REVIEW.PPTX" })).toBe("Q3 REVIEW.PPTX");
    expect(downloadName({ ...deck, name: "Budget", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })).toBe("Budget.xlsx");
  });
});
