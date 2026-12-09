import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/http";
import { AgentsPage } from "./AgentsPage";
import type { AgentInfo } from "./useAssistants";

// The Microsoft 365 list as the test sets it.
const m365 = vi.hoisted(() => ({ query: {} as Record<string, unknown> }));
vi.mock("./useM365Agents", () => ({ useM365Agents: () => m365.query }));

const helpdesk: AgentInfo = { id: "a1", graphId: "helpdesk", name: "Helpdesk", description: "IT help", isDefault: true, color: "teal", suggestions: [] };
const copilot = { id: "bizchat-as-gpt-scenario", name: "Microsoft 365 Copilot", provider: "Microsoft" };
const hr = { id: "T_1", name: "HR Assistant", provider: "Contoso HR" };
const refetch = vi.fn();
const loaded = (data: unknown[]) => ({ isPending: false, isFetching: false, error: null, data, refetch });

function show(over: Partial<ComponentProps<typeof AgentsPage>> = {}) {
  const props = {
    route: { source: "all" as const },
    go: vi.fn(),
    ours: { agents: [helpdesk], loading: false, reload: vi.fn() },
    lastUsedId: null,
    onStartChat: vi.fn(),
    onStartM365Chat: vi.fn(),
    ...over,
  };
  render(
    <MantineProvider>
      <AgentsPage {...props} />
    </MantineProvider>,
  );
  return props;
}

beforeEach(() => {
  refetch.mockClear();
  m365.query = loaded([copilot, hr]);
});

describe("My Agents", () => {
  it("shows STAAT agents while the Microsoft 365 agents still load", () => {
    m365.query = { isPending: true, isFetching: true, error: null, data: undefined, refetch };
    show();
    expect(screen.getByRole("button", { name: "Ask Helpdesk a question" })).toBeInTheDocument();
    expect(screen.getByText(/This can take up to a minute/)).toBeInTheDocument();
  });

  it("offers Try again when Microsoft 365 took too long", async () => {
    m365.query = { isPending: false, isFetching: false, error: new ApiError(504, "Gateway Timeout"), data: undefined, refetch };
    show();
    expect(screen.getByText("Microsoft 365 took too long to answer.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refetch).toHaveBeenCalled();
  });

  it("says when Microsoft 365 agents aren't set up, with nothing to try", () => {
    m365.query = { isPending: false, isFetching: false, error: new ApiError(503, "Service Unavailable"), data: undefined, refetch };
    show();
    expect(screen.getByText("Microsoft 365 agents aren't set up on this server.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("starts a chat only from the card's Ask a question button", async () => {
    const props = show();
    await userEvent.click(screen.getByText("Helpdesk"));
    expect(props.onStartChat).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Ask HR Assistant a question" }));
    expect(props.onStartM365Chat).toHaveBeenCalledWith(hr);
    await userEvent.click(screen.getByRole("button", { name: "Ask Helpdesk a question" }));
    expect(props.onStartChat).toHaveBeenCalledWith(helpdesk);
  });

  it("copies an agent's id", async () => {
    const user = userEvent.setup();
    show({ route: { source: "m365" } });
    expect(screen.getByText("ID: T_1")).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "Copy ID" })[1]);
    expect(await navigator.clipboard.readText()).toBe("T_1");
  });

  it("says a Microsoft 365 chat isn't possible yet without a relay assistant", () => {
    show({ onStartM365Chat: undefined });
    expect(screen.queryByRole("button", { name: "Ask HR Assistant a question" })).not.toBeInTheDocument();
    expect(screen.getAllByText(/Chat coming soon/)).toHaveLength(2);
    expect(screen.getByText(/Built by Contoso HR/)).toBeInTheDocument();
    expect(screen.getByText("ID: T_1")).toBeInTheDocument();
    expect(screen.getByText("ID: a1")).toBeInTheDocument();
  });

  it("shows one source per tab, and searches by name or provider", async () => {
    const props = show({ route: { source: "m365" } });
    expect(screen.queryByRole("region", { name: "STAAT Agents" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: /STAAT Agents/ }));
    expect(props.go).toHaveBeenCalledWith({ source: "ours" });

    await userEvent.type(screen.getByRole("textbox", { name: "Search agents" }), "contoso");
    expect(screen.getByRole("button", { name: "Ask HR Assistant a question" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ask Microsoft 365 Copilot a question" })).not.toBeInTheDocument();
  });
});
