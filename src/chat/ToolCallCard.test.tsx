import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PendingInterrupt, ToolCallView } from "@/agent/types";
import { RecentEmailsResultSchema } from "@/schemas/email";
import recentEmails from "@/test/fixtures/recent-emails.json";
import { renderWithProviders } from "@/test/render";
import { ToolCallCard } from "./ToolCallCard";

const inbox = RecentEmailsResultSchema.parse(recentEmails);
const props = { onAnswer: vi.fn(), onRespond: vi.fn(), running: false };

function view(partial: Partial<ToolCallView>): ToolCallView {
  return { id: "call_1", name: "tool", argsText: "{}", args: {}, status: "complete", declined: false, ...partial };
}

/** The "Show tool call details" toggle of the card for `toolName`. */
const detailsToggle = (toolName: string) =>
  within(screen.getByTestId(`tool-${toolName}`)).getByRole("button", { name: "Tool call details" });
const details = () => screen.queryByTestId("tool-call-details");

afterEach(() => vi.unstubAllGlobals());

describe("ToolCallCard: tool call details open only on request", () => {
  const generic = view({ id: "call_cc", name: "lookup_cost_center", args: { team: "Platform" }, result: { code: "CC-42" }, resultText: '{"code":"CC-42"}' });

  it("shows only the header for a tool without its own view", () => {
    renderWithProviders(<ToolCallCard call={generic} {...props} />);
    expect(screen.getByText("lookup_cost_center")).toBeInTheDocument();
    expect(detailsToggle("lookup_cost_center")).toHaveAttribute("aria-expanded", "false");
    expect(details()).not.toBeInTheDocument();
    expect(screen.queryByText(/CC-42/)).not.toBeInTheDocument();
  });

  it("shows the raw call on \"Show tool call details\" and hides it again", async () => {
    renderWithProviders(<ToolCallCard call={generic} {...props} />);
    await userEvent.click(detailsToggle("lookup_cost_center"));

    const panel = details()!;
    expect(panel).toBeInTheDocument();
    expect(detailsToggle("lookup_cost_center")).toHaveAttribute("aria-expanded", "true");
    expect(detailsToggle("lookup_cost_center")).toHaveAttribute("aria-controls", panel.id);
    expect(panel).toHaveTextContent("call_cc");
    expect(within(panel).getByRole("cell", { name: "team" })).toBeInTheDocument();
    expect(within(panel).getByRole("cell", { name: "Platform" })).toBeInTheDocument();
    // The raw result appears once, in the details.
    expect(screen.getAllByText(/"code": "CC-42"/)).toHaveLength(1);

    await userEvent.click(detailsToggle("lookup_cost_center"));
    expect(details()).not.toBeInTheDocument();
  });

  it("keeps each card's state separate", async () => {
    renderWithProviders(
      <>
        <ToolCallCard call={generic} {...props} />
        <ToolCallCard call={view({ id: "call_2", name: "lookup_office" })} {...props} />
      </>,
    );
    await userEvent.click(detailsToggle("lookup_office"));
    expect(screen.getAllByTestId("tool-call-details")).toHaveLength(1);
    expect(details()).toHaveTextContent("call_2");
  });

  it("never hides a tool's own view: only the details open and close", async () => {
    const call = view({ id: "call_inbox", name: "get_recent_emails", args: { limit: 8 }, argsText: '{"limit":8}', result: inbox, resultText: JSON.stringify(inbox) });
    renderWithProviders(<ToolCallCard call={call} {...props} />);
    const subject = () => screen.getByRole("heading", { name: inbox.emails[0].subject });
    expect(subject()).toBeInTheDocument();
    expect(details()).not.toBeInTheDocument();
    // The header is not a toggle; the details button is the only one.
    expect(screen.queryByRole("button", { name: /^Inbox/ })).not.toBeInTheDocument();

    await userEvent.click(detailsToggle("get_recent_emails"));
    expect(details()).toHaveTextContent("get_recent_emails");
    expect(subject()).toBeInTheDocument();
    await userEvent.click(detailsToggle("get_recent_emails"));
    expect(details()).not.toBeInTheDocument();
    expect(subject()).toBeInTheDocument();
  });

  it("says when a result does not fit its view, with the raw data in the details", async () => {
    const call = view({ name: "get_recent_emails", resultText: '{"unexpected":true}', result: { unexpected: true } });
    renderWithProviders(<ToolCallCard call={call} {...props} />);
    expect(screen.getByText(/doesn't have the shape the Inbox view expects/)).toBeInTheDocument();
    await userEvent.click(detailsToggle("get_recent_emails"));
    expect(details()).toHaveTextContent('"unexpected": true');
  });
});

describe("ToolCallCard: things the user must see", () => {
  it("shows an approval without a click, and its interrupt payload in the details", async () => {
    const args = { to: ["anna.keller@example.com"], subject: "Q3", body: "Hi" };
    const interrupt: PendingInterrupt = {
      id: "int-42",
      kind: "approval",
      toolCallId: "call_1",
      value: { type: "tool_approval", tool_call_id: "call_1", name: "send_email", args },
    };
    renderWithProviders(<ToolCallCard call={view({ name: "send_email", status: "awaiting_approval", args })} interrupt={interrupt} {...props} />);
    expect(screen.getByText("Approval needed")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send" })).toBeInTheDocument();

    await userEvent.click(detailsToggle("send_email"));
    expect(screen.getByRole("button", { name: "Send" })).toBeInTheDocument();
    const panel = details()!;
    expect(panel).toHaveTextContent("Interrupt (approval)");
    expect(panel).toHaveTextContent("id int-42");
    expect(panel).toHaveTextContent('"type": "tool_approval"');
    expect(panel).toHaveTextContent("No result yet: waiting for you.");
  });

  it("renders the people picker for a tool waiting on the user and answers it", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ items: [] }), { status: 200 })));
    const onRespond = vi.fn();
    const call = view({ name: "select_person", status: "awaiting_input", args: { query: "Zed" } });
    renderWithProviders(<ToolCallCard call={call} {...props} onRespond={onRespond} />);
    expect(screen.getByText("Your input needed")).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(onRespond).toHaveBeenCalledWith("call_1", expect.objectContaining({ cancelled: true }));
  });

  it("answers an input request without a widget through the generic card", async () => {
    const onAnswer = vi.fn();
    const interrupt: PendingInterrupt = { id: "int-9", kind: "input", value: { type: "user_input", name: "pick_date" }, toolCallId: "call_1" };
    const call = view({ name: "pick_date", status: "awaiting_input" });
    renderWithProviders(<ToolCallCard call={call} interrupt={interrupt} {...props} onAnswer={onAnswer} />);
    await userEvent.click(screen.getByRole("button", { name: "Approve" }));
    expect(onAnswer).toHaveBeenCalledWith("int-9", { status: "resolved", payload: { type: "approve" } });
  });

  it("shows failures, labels a rejected approval as declined, and keeps the full text in the details", async () => {
    const call = view({ name: "send_email", status: "error", resultText: "User rejected the tool call for `send_email`", error: "error", declined: true });
    renderWithProviders(<ToolCallCard call={call} {...props} />);
    expect(screen.getByText("Declined")).toBeInTheDocument();
    expect(screen.getByText("User rejected the tool call for `send_email`")).toBeInTheDocument();
    await userEvent.click(detailsToggle("send_email"));
    expect(details()).toHaveTextContent("Result (error)");
  });

  it("shortens a very long error message", () => {
    const call = view({ name: "fetch_document", status: "error", resultText: `Traceback ${"x".repeat(5000)}`, error: "error" });
    renderWithProviders(<ToolCallCard call={call} {...props} />);
    expect(screen.getByText(/^Traceback/).textContent!.length).toBeLessThan(600);
  });

  it("shows the framework's edit note in the details", async () => {
    const note = "Note: a human reviewer replaced this tool call before it ran.";
    const call = view({ name: "send_email", result: { status: "sent" }, resultText: `${note}\n\nTool response:\n{"status":"sent"}`, resultNote: note });
    renderWithProviders(<ToolCallCard call={call} {...props} />);
    expect(screen.getByText("Edited by you")).toBeInTheDocument();
    await userEvent.click(detailsToggle("send_email"));
    expect(details()).toHaveTextContent(`Note added by the agent framework: ${note}`);
  });
});

describe("ToolCallCard: large values", () => {
  const big = { title: "Handbook", content: Array.from({ length: 20000 }, (_, i) => `Line ${i} of the document`).join("\n") };

  it("shows only the start of a large result until asked", async () => {
    renderWithProviders(<ToolCallCard call={view({ name: "fetch_document", result: big, resultText: JSON.stringify(big) })} {...props} />);
    await userEvent.click(detailsToggle("fetch_document"));
    const code = screen.getByText(/"title": "Handbook"/);
    expect(code.textContent!.length).toBeLessThan(2_000);
    await userEvent.click(screen.getByRole("button", { name: /Show all \(\d+ lines, \d+ KB\)/ }));
    expect(screen.getByText(/Line 19999 of the document/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Collapse" }));
    expect(screen.queryByText(/Line 19999 of the document/)).not.toBeInTheDocument();
  });

  it("caps long argument values", async () => {
    renderWithProviders(<ToolCallCard call={view({ name: "write_doc", args: { body: "x".repeat(50_000) } })} {...props} />);
    await userEvent.click(detailsToggle("write_doc"));
    expect(screen.getByRole("cell", { name: /^x+/ }).textContent!.length).toBeLessThan(2_000);
  });
});
