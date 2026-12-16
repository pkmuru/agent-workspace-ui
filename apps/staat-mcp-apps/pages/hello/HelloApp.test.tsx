import { MantineProvider } from "@mantine/core";
import type { CallToolResult } from "@modelcontextprotocol/client";
import { theme } from "@staat-app/brand/theme";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { type AppHost, AppHostContext } from "@/AppHostContext";
import { HelloApp } from "./HelloApp";

const hello = (greeting: string): CallToolResult => ({
  content: [{ type: "text", text: greeting }],
  structuredContent: { greeting, servedAt: "2026-12-11T09:00:00.000Z" },
});

function renderPage(host: Partial<AppHost>) {
  const value: AppHost = {
    toolInput: undefined, toolResult: undefined, cancelled: false, callTool: vi.fn(), openLink: vi.fn(),
    displayMode: "inline", availableDisplayModes: ["inline"], requestDisplayMode: vi.fn(), ...host,
  };
  render(
    <MantineProvider theme={theme}>
      <AppHostContext.Provider value={value}>
        <HelloApp />
      </AppHostContext.Provider>
    </MantineProvider>,
  );
}

describe("HelloApp", () => {
  it("waits for the tool's result", () => {
    renderPage({ toolInput: { name: "Ada" } });
    expect(screen.getByText("Waiting for the greeting…")).toBeInTheDocument();
  });

  it("shows the greeting the tool returned", () => {
    renderPage({ toolInput: { name: "Ada" }, toolResult: hello("Hello, Ada!") });
    expect(screen.getByRole("heading", { name: "Hello, Ada!" })).toBeInTheDocument();
    expect(screen.getByText("hello_greet · Ada")).toBeInTheDocument();
  });

  it("asks the MCP server, through the host, for a new greeting with the same name", async () => {
    const callTool = vi.fn(async () => hello("Hello again, Ada!"));
    renderPage({ toolInput: { name: "Ada" }, toolResult: hello("Hello, Ada!"), callTool });
    await userEvent.click(screen.getByRole("button", { name: "Say hello again" }));
    expect(callTool).toHaveBeenCalledWith("hello_greet", { name: "Ada" });
    expect(await screen.findByRole("heading", { name: "Hello again, Ada!" })).toBeInTheDocument();
  });

  it("shows the error a tool reports, and a call that fails", async () => {
    const callTool = vi
      .fn<AppHost["callTool"]>()
      .mockResolvedValueOnce({ content: [{ type: "text", text: "Backend down" }], isError: true })
      .mockRejectedValueOnce(new Error("Not connected to the host yet"));
    renderPage({ toolInput: { name: "Ada" }, toolResult: hello("Hello, Ada!"), callTool });
    const again = screen.getByRole("button", { name: "Say hello again" });
    await userEvent.click(again);
    expect(await screen.findByText("Backend down")).toBeInTheDocument();
    await userEvent.click(again);
    expect(await screen.findByText("Not connected to the host yet")).toBeInTheDocument();
  });

  it("says when the tool call was cancelled", () => {
    renderPage({ toolInput: { name: "Ada" }, cancelled: true });
    expect(screen.getByText("The tool call was cancelled.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Say hello again" })).toBeDisabled();
  });
});
