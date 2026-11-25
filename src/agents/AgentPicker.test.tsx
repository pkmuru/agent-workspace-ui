import type { Assistant } from "@langchain/langgraph-sdk";
import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import agentLogo from "@/assets/agent.svg";
import { AgentPicker } from "./AgentPicker";
import { type AgentInfo, toAgentInfo } from "./useAssistants";

function assistant(partial: Partial<Assistant>): Assistant {
  return {
    assistant_id: "id",
    graph_id: "graph",
    name: "graph",
    config: {},
    context: {},
    metadata: { created_by: "system" },
    version: 1,
    created_at: "2026-11-19T00:00:00Z",
    updated_at: "2026-11-19T00:00:00Z",
    ...partial,
  } as Assistant;
}

const workspace = toAgentInfo(assistant({ assistant_id: "a-ws", graph_id: "workspace", name: "Workspace assistant", description: "Inbox and email" }));
const helpdesk = toAgentInfo(assistant({ assistant_id: "a-hd", graph_id: "helpdesk", name: "IT helpdesk", description: "VPN and passwords" }));
const custom = toAgentInfo(assistant({ assistant_id: "a-x", graph_id: "finance_graph", name: "LangGraph", metadata: {} }));
const extra = toAgentInfo(assistant({ assistant_id: "a-y", graph_id: "travel", name: "Travel desk", description: undefined }));

function renderPicker(props: Partial<Parameters<typeof AgentPicker>[0]> = {}) {
  const onSelect = vi.fn();
  const onRetry = vi.fn();
  render(
    <MantineProvider>
      <AgentPicker agents={[helpdesk, workspace]} loading={false} onRetry={onRetry} onSelect={onSelect} {...props} />
    </MantineProvider>,
  );
  return { onSelect, onRetry };
}

describe("toAgentInfo", () => {
  it("adds presentation by graph id and falls back for unknown agents", () => {
    expect(workspace).toMatchObject({ id: "a-ws", name: "Workspace assistant", color: "red", isDefault: true });
    expect(workspace.suggestions.length).toBeGreaterThan(0);
    // The server's placeholder name "LangGraph" is replaced by the graph id.
    expect(custom).toMatchObject({ name: "finance_graph", color: "gray", isDefault: false, suggestions: [] });
    expect(extra.description).toBeUndefined();
  });
});

describe("AgentPicker", () => {
  it("lists the agents and starts a chat with the chosen one", async () => {
    const { onSelect } = renderPicker({ lastUsedId: "a-ws" });
    expect(screen.getByText("Inbox and email")).toBeInTheDocument();
    expect(screen.getByText("Last used")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Start a chat with IT helpdesk" }));
    expect(onSelect).toHaveBeenCalledWith(helpdesk);
  });

  it("shows the default agent logo on each card", () => {
    renderPicker();
    const card = screen.getByRole("button", { name: "Start a chat with IT helpdesk" });
    expect(card.querySelector("img")).toHaveAttribute("src", agentLogo);
  });

  it("filters when there are many agents", async () => {
    const agents: AgentInfo[] = [helpdesk, workspace, custom, extra];
    renderPicker({ agents });
    await userEvent.type(screen.getByLabelText("Search agents"), "vpn");
    expect(screen.getByRole("button", { name: "Start a chat with IT helpdesk" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Start a chat with Travel desk" })).not.toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("Search agents"));
    await userEvent.type(screen.getByLabelText("Search agents"), "zzz");
    expect(screen.getByText('No agent matches "zzz".')).toBeInTheDocument();
  });

  it("shows loading placeholders, errors with retry, and an empty list", async () => {
    const { unmount } = render(
      <MantineProvider>
        <AgentPicker agents={undefined} loading onRetry={vi.fn()} onSelect={vi.fn()} />
      </MantineProvider>,
    );
    expect(screen.getAllByTestId("agent-skeleton")).toHaveLength(3);
    unmount();

    const { onRetry } = renderPicker({ agents: undefined, error: { status: 401, message: "Sign in again." } });
    expect(screen.getByText("Couldn't load the agents")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalled();
  });

  it("says so when no agent is available", () => {
    renderPicker({ agents: [] });
    expect(screen.getByText("No agents are available for your account.")).toBeInTheDocument();
  });
});
