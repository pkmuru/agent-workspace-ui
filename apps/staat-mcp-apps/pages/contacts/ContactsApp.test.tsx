import { MantineProvider } from "@mantine/core";
import { theme } from "@staat-app/brand/theme";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { type AppHost, AppHostContext } from "@/AppHostContext";
import { ContactsApp } from "./ContactsApp";
import { searchClients } from "./contactsMock";

/** The host's contacts_search: the sample clients. */
const search = () => vi.fn(async (_tool: string, args: Record<string, unknown> = {}) => searchClients(args));

function renderPage(host: Partial<AppHost>) {
  const value: AppHost = {
    toolInput: { text: "gavinski" }, toolResult: undefined, cancelled: false, callTool: search(), openLink: vi.fn(),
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
  it("waits for what to search for", () => {
    const host = renderPage({ toolInput: undefined });
    expect(screen.getByText("Waiting for the search…")).toBeInTheDocument();
    expect(host.callTool).not.toHaveBeenCalled();
  });

  it("searches with contacts_search, once, for what it is opened with", async () => {
    const host = renderPage({ toolInput: { text: "gavinski", other: "dropped" } });
    expect(screen.getByText("Searching for clients…")).toBeInTheDocument();
    expect(await screen.findByText("2 clients")).toBeInTheDocument();
    expect(host.callTool).toHaveBeenCalledTimes(1);
    expect(host.callTool).toHaveBeenCalledWith("contacts_search", { text: "gavinski" });
  });

  it("says why when the host refuses its search", async () => {
    const callTool = vi.fn(async () => {
      throw new Error("contacts_search is not a tool this app may call.");
    });
    renderPage({ callTool });
    expect(await screen.findByText("contacts_search is not a tool this app may call.")).toBeInTheDocument();
  });

  it("lists the clients in the conversation and offers the full view", async () => {
    const host = renderPage({});
    expect(await screen.findByText("2 clients")).toBeInTheDocument();
    expect(screen.getByText("MR JAMES R GAVINSKI")).toBeInTheDocument();
    expect(screen.queryByText("Accounts")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Open full view" }));
    expect(host.requestDisplayMode).toHaveBeenCalledWith("fullscreen");
  });

  it("shows a client's details in the full view, and another client's on a click", async () => {
    renderPage({ displayMode: "fullscreen" });
    expect(await screen.findByText("Gavinski Logistics LLC")).toBeInTheDocument();
    expect(screen.getByText("9361832300")).toBeInTheDocument();
    await userEvent.click(screen.getByText("JAMIE GAVINSKI"));
    expect(screen.getByText("88 Lake Shore Drive, Chicago, IL 60611, US")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show in the chat" })).toBeInTheDocument();
  });

  it("searches again by calling contacts_search through the host, and loads more", async () => {
    const callTool = search();
    renderPage({ toolInput: { limit: 1 }, displayMode: "fullscreen", callTool });
    expect(await screen.findByText("1 of 3 clients")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(callTool).toHaveBeenCalledWith("contacts_search", { limit: 1, offset: 1 });
    expect(await screen.findByText("2 of 3 clients")).toBeInTheDocument();

    await userEvent.type(screen.getByRole("textbox", { name: "Search" }), "muster");
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(callTool).toHaveBeenLastCalledWith("contacts_search", { text: "muster" });
    expect(await screen.findByText("Bahnhofstrasse 1, Zurich, 8001, CH")).toBeInTheDocument();
  });

  it("shows a search the tool failed, and offers no switch the host does not have", async () => {
    const callTool = vi.fn(async () => ({ content: [{ type: "text" as const, text: "This user is not set up for any client split." }], isError: true }));
    renderPage({ availableDisplayModes: ["inline"], callTool });
    expect(await screen.findByText("This user is not set up for any client split.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open full view" })).not.toBeInTheDocument();
  });
});
