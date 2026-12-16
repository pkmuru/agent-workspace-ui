import { MantineProvider } from "@mantine/core";
import { theme } from "@staat-app/brand/theme";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { type AppHost, AppHostContext } from "@/AppHostContext";
import { ContactsApp } from "./ContactsApp";
import { searchClients } from "./contactsMock";

function renderPage(host: Partial<AppHost>) {
  const value: AppHost = {
    toolInput: { text: "gavinski" }, toolResult: undefined, cancelled: false, callTool: vi.fn(), openLink: vi.fn(),
    displayMode: "inline", availableDisplayModes: ["inline", "fullscreen"], requestDisplayMode: vi.fn(), ...host,
  };
  render(
    <MantineProvider theme={theme}>
      <AppHostContext.Provider value={value}>
        <ContactsApp />
      </AppHostContext.Provider>
    </MantineProvider>,
  );
  return value;
}

describe("ContactsApp", () => {
  it("waits for the tool's result", () => {
    renderPage({});
    expect(screen.getByText("Waiting for the clients…")).toBeInTheDocument();
  });

  it("lists the clients in the conversation and offers the full view", async () => {
    const host = renderPage({ toolResult: searchClients({ text: "gavinski" }) });
    expect(screen.getByText("2 clients")).toBeInTheDocument();
    expect(screen.getByText("MR JAMES R GAVINSKI")).toBeInTheDocument();
    expect(screen.queryByText("Accounts")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Open full view" }));
    expect(host.requestDisplayMode).toHaveBeenCalledWith("fullscreen");
  });

  it("shows a client's details in the full view, and another client's on a click", async () => {
    renderPage({ toolResult: searchClients({ text: "gavinski" }), displayMode: "fullscreen" });
    expect(screen.getByText("Gavinski Logistics LLC")).toBeInTheDocument();
    expect(screen.getByText("9361832300")).toBeInTheDocument();
    await userEvent.click(screen.getByText("JAMIE GAVINSKI"));
    expect(screen.getByText("88 Lake Shore Drive, Chicago, IL 60611, US")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show in the chat" })).toBeInTheDocument();
  });

  it("searches again by calling contacts_search through the host, and loads more", async () => {
    const callTool = vi.fn(async (_tool: string, args: Record<string, unknown> = {}) => searchClients(args));
    renderPage({ toolInput: { limit: 1 }, toolResult: searchClients({ limit: 1 }), displayMode: "fullscreen", callTool });
    expect(screen.getByText("1 of 3 clients")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(callTool).toHaveBeenCalledWith("contacts_search", { limit: 1, offset: 1 });
    expect(await screen.findByText("2 of 3 clients")).toBeInTheDocument();

    await userEvent.type(screen.getByRole("textbox", { name: "Search" }), "muster");
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(callTool).toHaveBeenLastCalledWith("contacts_search", { text: "muster" });
    expect(await screen.findByText("Bahnhofstrasse 1, Zurich, 8001, CH")).toBeInTheDocument();
  });

  it("shows a failed call, and offers no switch the host does not have", () => {
    renderPage({
      availableDisplayModes: ["inline"],
      toolResult: { content: [{ type: "text", text: "This user is not set up for any client split." }], isError: true },
    });
    expect(screen.getByText("This user is not set up for any client split.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open full view" })).not.toBeInTheDocument();
  });
});
