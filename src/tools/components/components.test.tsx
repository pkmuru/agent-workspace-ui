import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PendingInterrupt, ToolCallView } from "@/agent/types";
import { RecentEmailsResultSchema } from "@/schemas/email";
import { KnowledgeArticles } from "./KnowledgeArticles";
import recentEmails from "@/test/fixtures/recent-emails.json";
import { renderWithProviders } from "@/test/render";
import { Inbox } from "./Inbox";
import { PeoplePicker } from "./PeoplePicker";
import { SendEmailApproval } from "./SendEmailApproval";

function view(partial: Partial<ToolCallView>): ToolCallView {
  return { id: "call_1", name: "tool", argsText: "{}", args: {}, status: "complete", declined: false, ...partial };
}

describe("Inbox", () => {
  const inbox = RecentEmailsResultSchema.parse(recentEmails);

  it("lists emails and shows the selected one in the reading pane", async () => {
    const send = vi.fn(async () => {});
    renderWithProviders(<Inbox {...inbox} />, { send });

    expect(screen.getByText("3 unread")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: inbox.emails[0].subject })).toBeInTheDocument();

    await userEvent.click(screen.getByText(inbox.emails[2].subject));
    expect(screen.getByRole("heading", { name: inbox.emails[2].subject })).toBeInTheDocument();

    // Reading-pane actions talk back to the agent.
    await userEvent.click(screen.getByRole("button", { name: /Open full email/ }));
    expect(send).toHaveBeenCalledWith(`Open email ${inbox.emails[2].id}`);
  });
});

describe("PeoplePicker", () => {
  const people = [
    { id: "p-001", displayName: "Anna Keller", email: "anna.keller@example.com", jobTitle: "Finance Business Partner", department: "Group Finance" },
    { id: "p-002", displayName: "Anna Morales", email: "anna.morales@example.com", jobTitle: "Product Owner", department: "Digital Channels" },
  ];

  afterEach(() => vi.unstubAllGlobals());

  it("searches our API with the bearer token and returns the chosen person", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ items: people }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const respond = vi.fn();
    const call = view({ name: "select_person", status: "awaiting_input", args: { query: "Anna", purpose: "Choose the recipient" } });

    renderWithProviders(<PeoplePicker call={call} respond={respond} disabled={false} />, {
      getAccessToken: async () => "tok-123",
    });

    expect(screen.getByText("Choose the recipient")).toBeInTheDocument();
    await userEvent.click(await screen.findByText("Anna Morales"));
    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));

    expect(respond).toHaveBeenCalledWith({ selected: [people[1]] });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/api/people?q=Anna");
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer tok-123");
  });

  it("can be cancelled", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ items: [] }), { status: 200 })));
    const respond = vi.fn();
    const call = view({ name: "select_person", status: "awaiting_input", args: { query: "Zed" } });
    renderWithProviders(<PeoplePicker call={call} respond={respond} disabled={false} />);
    expect(await screen.findByText('No one matches "Zed".')).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(respond).toHaveBeenCalledWith(expect.objectContaining({ cancelled: true }));
  });

  it("shows the selection read-only once answered", () => {
    const call = view({ name: "select_person", status: "complete", resultText: JSON.stringify({ selected: [people[0]] }) });
    renderWithProviders(<PeoplePicker call={call} respond={vi.fn()} disabled={false} />);
    expect(screen.getByText("Anna Keller")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirm" })).not.toBeInTheDocument();
  });
});

describe("SendEmailApproval", () => {
  const args = { to: ["anna.keller@example.com"], subject: "Q3 summary", body: "Hi Anna,\n\nNumbers attached." };
  const interrupt: PendingInterrupt = {
    id: "int-1",
    kind: "approval",
    toolCallId: "call_1",
    toolName: "send_email",
    value: { type: "tool_approval", tool_call_id: "call_1", name: "send_email", args },
  };
  const call = view({ name: "send_email", status: "awaiting_approval", args });

  it("approves", async () => {
    const onAnswer = vi.fn();
    renderWithProviders(<SendEmailApproval call={call} interrupt={interrupt} onAnswer={onAnswer} disabled={false} />);
    expect(screen.getByText("anna.keller@example.com")).toBeInTheDocument();
    expect(screen.getByText("Q3 summary")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(onAnswer).toHaveBeenCalledWith({ status: "resolved", payload: { type: "approve" } });
  });

  it("sends an edit decision with the changed fields", async () => {
    const onAnswer = vi.fn();
    renderWithProviders(<SendEmailApproval call={call} interrupt={interrupt} onAnswer={onAnswer} disabled={false} />);
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    const subject = screen.getByLabelText("Subject");
    fireEvent.change(subject, { target: { value: "Q3 summary (final)" } });
    await userEvent.click(screen.getByRole("button", { name: "Send edited email" }));
    expect(onAnswer).toHaveBeenCalledWith({
      status: "resolved",
      payload: { type: "edit", edited_action: { name: "send_email", args: { ...args, subject: "Q3 summary (final)" } } },
    });
  });

  it("rejects with a reason", async () => {
    const onAnswer = vi.fn();
    renderWithProviders(<SendEmailApproval call={call} interrupt={interrupt} onAnswer={onAnswer} disabled={false} />);
    await userEvent.click(screen.getByRole("button", { name: "Don't send" }));
    await userEvent.type(screen.getByLabelText(/Tell the assistant why/), "Wrong Anna");
    await userEvent.click(screen.getByRole("button", { name: "Don't send" }));
    await waitFor(() =>
      expect(onAnswer).toHaveBeenCalledWith({ status: "resolved", payload: { type: "reject", message: "Wrong Anna" } }),
    );
  });

  it("wraps decisions for batched HITL interrupts", async () => {
    const onAnswer = vi.fn();
    const batched: PendingInterrupt = {
      ...interrupt,
      value: { action_requests: [{ name: "send_email", args }], review_configs: [{ action_name: "send_email", allowed_decisions: ["approve", "reject"] }] },
    };
    renderWithProviders(<SendEmailApproval call={call} interrupt={batched} onAnswer={onAnswer} disabled={false} />);
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(onAnswer).toHaveBeenCalledWith({ status: "resolved", payload: { decisions: [{ type: "approve" }] } });
  });
});

describe("KnowledgeArticles", () => {
  it("highlights the best match", () => {
    renderWithProviders(
      <KnowledgeArticles articles={[
        { id: "kb-1", title: "Connect to the VPN", category: "Network", summary: "Install the client." },
        { id: "kb-2", title: "Reset your password", summary: "Use the portal." },
      ]} />,
    );
    expect(screen.getByText("Best match")).toBeInTheDocument();
    expect(screen.getByText("Connect to the VPN")).toBeInTheDocument();
    expect(screen.getByText("Use the portal.")).toBeInTheDocument();
  });
});
