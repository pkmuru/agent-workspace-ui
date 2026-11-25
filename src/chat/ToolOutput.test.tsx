import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PendingInterrupt, ToolCallView } from "@/agent/types";
import { RecentEmailsResultSchema } from "@/schemas/email";
import recentEmails from "@/test/fixtures/recent-emails.json";
import { renderWithProviders } from "@/test/render";
import { ToolOutput } from "./ToolOutput";

const inbox = RecentEmailsResultSchema.parse(recentEmails);
const props = { onAnswer: vi.fn(), onRespond: vi.fn(), running: false };

function view(partial: Partial<ToolCallView>): ToolCallView {
  return { id: "call_1", name: "tool", argsText: "{}", args: {}, status: "complete", declined: false, ...partial };
}

afterEach(() => vi.unstubAllGlobals());

describe("ToolOutput: only what the user needs, in the conversation", () => {
  it("renders nothing for a tool without its own view", () => {
    const call = view({ name: "lookup_cost_center", result: { code: "CC-42" }, resultText: '{"code":"CC-42"}' });
    renderWithProviders(<ToolOutput call={call} {...props} />);
    expect(screen.queryByTestId("tool-lookup_cost_center")).not.toBeInTheDocument();
    expect(screen.queryByText(/CC-42/)).not.toBeInTheDocument();
  });

  it("always shows a tool's own view, with no toggle", () => {
    const call = view({ name: "get_recent_emails", args: { limit: 8 }, argsText: '{"limit":8}', result: inbox, resultText: JSON.stringify(inbox) });
    renderWithProviders(<ToolOutput call={call} {...props} />);
    expect(screen.getByRole("heading", { name: inbox.emails[0].subject })).toBeInTheDocument();
    expect(screen.queryByTestId("tool-call-details")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /details/i })).not.toBeInTheDocument();
  });

  it("says when a result does not fit its view", () => {
    const call = view({ name: "get_recent_emails", resultText: '{"unexpected":true}', result: { unexpected: true } });
    renderWithProviders(<ToolOutput call={call} {...props} />);
    expect(screen.getByText(/doesn't have the shape the Inbox view expects/)).toBeInTheDocument();
  });

  it("shows an approval without a click", () => {
    const args = { to: ["anna.keller@example.com"], subject: "Q3", body: "Hi" };
    const interrupt: PendingInterrupt = {
      id: "int-42",
      kind: "approval",
      toolCallId: "call_1",
      value: { type: "tool_approval", tool_call_id: "call_1", name: "send_email", args },
    };
    renderWithProviders(<ToolOutput call={view({ name: "send_email", status: "awaiting_approval", args })} interrupt={interrupt} {...props} />);
    expect(screen.getByText("Approval needed")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send" })).toBeInTheDocument();
  });

  it("renders the people picker for a tool waiting on the user and answers it", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ items: [] }), { status: 200 })));
    const onRespond = vi.fn();
    const call = view({ name: "select_person", status: "awaiting_input", args: { query: "Zed" } });
    renderWithProviders(<ToolOutput call={call} {...props} onRespond={onRespond} />);
    expect(screen.getByText("Your input needed")).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(onRespond).toHaveBeenCalledWith("call_1", expect.objectContaining({ cancelled: true }));
  });

  it("answers an input request without a widget through the generic card", async () => {
    const onAnswer = vi.fn();
    const interrupt: PendingInterrupt = { id: "int-9", kind: "input", value: { type: "user_input", name: "pick_date" }, toolCallId: "call_1" };
    const call = view({ name: "pick_date", status: "awaiting_input" });
    renderWithProviders(<ToolOutput call={call} interrupt={interrupt} {...props} onAnswer={onAnswer} />);
    await userEvent.click(screen.getByRole("button", { name: "Approve" }));
    expect(onAnswer).toHaveBeenCalledWith("int-9", { status: "resolved", payload: { type: "approve" } });
  });

  it("shows failures and labels a rejected approval as declined", () => {
    const call = view({ name: "send_email", status: "error", resultText: "User rejected the tool call for `send_email`", error: "error", declined: true });
    renderWithProviders(<ToolOutput call={call} {...props} />);
    expect(screen.getByText("Declined")).toBeInTheDocument();
    expect(screen.getByText("User rejected the tool call for `send_email`")).toBeInTheDocument();
  });

  it("shortens a very long error message", () => {
    const call = view({ name: "fetch_document", status: "error", resultText: `Traceback ${"x".repeat(5000)}`, error: "error" });
    renderWithProviders(<ToolOutput call={call} {...props} />);
    expect(screen.getByText(/^Traceback/).textContent!.length).toBeLessThan(600);
  });

  it("marks a result the user edited at the approval step", () => {
    const note = "Note: a human reviewer replaced this tool call before it ran.";
    const sent = { status: "sent", messageId: "m-1", sentAt: "2026-11-25T10:00:00Z", to: ["anna.keller@example.com"], cc: [], subject: "Q3" };
    const call = view({ name: "send_email", result: sent, resultText: `${note}\n\nTool response:\n${JSON.stringify(sent)}`, resultNote: note });
    renderWithProviders(<ToolOutput call={call} {...props} />);
    expect(screen.getByText("Edited by you")).toBeInTheDocument();
  });
});
