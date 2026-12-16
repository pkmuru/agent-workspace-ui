import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ToolCallView } from "@/lib/agent-server/agentTypes";
import type { AppPanel } from "./appPanel";
import { AppPanelContext } from "./appPanel";
import { ToolApp } from "./ToolApp";

// The MCP server and the page itself are not part of this test: only where the app shows.
const page = vi.hoisted(() => ({ display: "inline" as "inline" | "drawer" }));
vi.mock("./useMcpApps", () => ({
  useMcpToken: () => async () => undefined,
  useAppPage: (uri: string) => ({ isPending: false, isError: false, data: { uri, html: "", csp: undefined, display: page.display } }),
}));
vi.mock("./McpAppFrame", () => ({ default: () => <p>the app's page</p> }));

const call: ToolCallView = { id: "c1", name: "hello_greet", argsText: "{}", args: {}, status: "complete", declined: false };

function show({ display = "inline", live = false, panel }: { display?: "inline" | "drawer"; live?: boolean; panel?: Partial<AppPanel> | null }) {
  page.display = display;
  const value: AppPanel | null = panel === null ? null : { open: vi.fn(), showInline: vi.fn(), shown: null, inline: new Set(), opensItself: true, ...panel };
  render(
    <MantineProvider>
      <AppPanelContext.Provider value={value}>
        <ToolApp call={call} uri="ui://staat/hello" title="Hello" live={live} />
      </AppPanelContext.Provider>
    </MantineProvider>,
  );
  return value;
}

describe("ToolApp", () => {
  it("shows an inline app in the conversation, with a way to the side panel", async () => {
    const panel = show({});
    expect(await screen.findByText("the app's page")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Open in the side panel" }));
    expect(panel?.open).toHaveBeenCalledWith({ call, uri: "ui://staat/hello", title: "Hello" });
  });

  it("offers a drawer app of an earlier call without opening it", async () => {
    const panel = show({ display: "drawer" });
    expect(screen.queryByText("the app's page")).not.toBeInTheDocument();
    expect(panel?.open).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Show it here" }));
    expect(panel?.showInline).toHaveBeenCalledWith("c1");
  });

  it("opens a drawer app in the panel by itself when its call just finished", () => {
    const panel = show({ display: "drawer", live: true });
    expect(panel?.open).toHaveBeenCalledTimes(1);
  });

  it("waits for a click when the chat is docked or behind another one", () => {
    const panel = show({ display: "drawer", live: true, panel: { opensItself: false } });
    expect(panel?.open).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Open" })).toBeInTheDocument();
  });

  it("keeps a drawer app the user moved here in the conversation", async () => {
    const panel = show({ display: "drawer", live: true, panel: { inline: new Set(["c1"]) } });
    expect(await screen.findByText("the app's page")).toBeInTheDocument();
    expect(panel?.open).not.toHaveBeenCalled();
  });

  it("says where the app is while the panel shows it", async () => {
    const panel = show({ panel: { shown: "c1" } });
    expect(screen.getByText("Hello is open in the side panel.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Show it here" }));
    expect(panel?.showInline).toHaveBeenCalledWith("c1");
  });

  it("shows every app inline where there is no panel", async () => {
    show({ display: "drawer", panel: null });
    expect(await screen.findByText("the app's page")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open in the side panel" })).not.toBeInTheDocument();
  });
});
