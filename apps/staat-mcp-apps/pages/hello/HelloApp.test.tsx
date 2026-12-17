import { MantineProvider } from "@mantine/core";
import { theme } from "@staat-app/brand/theme";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { type AppHost, AppHostContext } from "@/AppHostContext";
import { HelloApp } from "./HelloApp";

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
  return value;
}

describe("HelloApp", () => {
  it("waits for the name", () => {
    renderPage({});
    expect(screen.getByText("Waiting for a name…")).toBeInTheDocument();
  });

  it("greets the name it is opened with, and calls nothing", () => {
    const host = renderPage({ toolInput: { name: "Ada" } });
    expect(screen.getByRole("heading", { name: "Hello, Ada!" })).toBeInTheDocument();
    expect(screen.getByText("hello_greet · Ada")).toBeInTheDocument();
    expect(host.callTool).not.toHaveBeenCalled();
  });

  it("shows the error a tool reports", () => {
    renderPage({ toolInput: { name: "Ada" }, toolResult: { content: [{ type: "text", text: "Not allowed" }], isError: true } });
    expect(screen.getByText("Not allowed")).toBeInTheDocument();
  });

  it("says when the tool call was cancelled", () => {
    renderPage({ toolInput: { name: "Ada" }, cancelled: true });
    expect(screen.getByText("The tool call was cancelled.")).toBeInTheDocument();
  });
});
