import { MantineProvider } from "@mantine/core";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AppPreview } from "./AppPreview";

// The frame itself is tested on its own (McpAppFrame.test.tsx): here a stand-in records its props.
const fake = vi.hoisted(() => ({ frames: [] as Array<Record<string, any>> }));
vi.mock("./McpAppFrame", () => ({
  default: (props: Record<string, any>) => {
    fake.frames.push(props);
    return <div data-testid="frame">{props.mode}</div>;
  },
}));
vi.mock("./useMcpApps", () => ({
  useMcpToken: () => async () => undefined,
  useAppPage: () => ({
    data: { uri: "ui://staat/contacts", html: "<html></html>", csp: undefined, display: "drawer", tools: ["contacts_search"] },
    isPending: false, isError: false, isFetching: false, dataUpdatedAt: 1, refetch: vi.fn(),
  }),
}));

const args = { text: "gavinski" };
const result = { content: [{ type: "text" as const, text: "Shown to the user in the app \"Contacts\"." }], structuredContent: args };

function preview() {
  fake.frames.length = 0;
  render(<MantineProvider env="test"><AppPreview uri="ui://staat/contacts" title="Contacts" toolName="show_contacts" args={args} result={result} /></MantineProvider>);
}

describe("AppPreview", () => {
  it("opens the page with the test's arguments and result, as a tool call would", async () => {
    preview();
    await screen.findByTestId("frame");
    const { call, mode } = fake.frames.at(-1)!;
    expect(mode).toBe("inline");
    expect(call).toMatchObject({ name: "show_contacts", args, status: "complete", resultText: result.content[0].text, artifact: { structured_content: args } });
    expect(screen.getByText(/here contacts_search/)).toBeInTheDocument();
  });

  it("shows the page as in the side panel, and when the page asks for it", async () => {
    preview();
    await screen.findByTestId("frame");
    await userEvent.click(screen.getByText("Side panel"));
    expect(fake.frames.at(-1)!.mode).toBe("fullscreen");
    act(() => {
      expect(fake.frames.at(-1)!.onDisplayMode("inline")).toBe("inline");
    });
    expect(fake.frames.at(-1)!.mode).toBe("inline");
  });

  it("lists the page's tool calls, newest first", async () => {
    preview();
    await screen.findByTestId("frame");
    expect(screen.getByText("None yet.")).toBeInTheDocument();
    act(() => {
      fake.frames.at(-1)!.onToolCall({ tool: "contacts_search", outcome: "ok", ms: 42 });
      fake.frames.at(-1)!.onToolCall({ tool: "payments_send", outcome: "refused", ms: 0, message: "payments_send is not a tool this app may call." });
    });
    const rows = screen.getAllByRole("row").map((row) => row.textContent);
    expect(rows).toEqual(["payments_sendrefusedpayments_send is not a tool this app may call.", "contacts_searchok42 ms"]);
  });
});
