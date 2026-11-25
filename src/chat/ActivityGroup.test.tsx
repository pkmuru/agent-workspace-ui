import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { ActivityStep, PendingInterrupt, ToolCallView } from "@/agent/types";
import { renderWithProviders } from "@/test/render";
import { ActivityGroup, formatDuration } from "./ActivityGroup";

function view(partial: Partial<ToolCallView>): ToolCallView {
  return { id: "call_1", name: "tool", argsText: "{}", args: {}, status: "complete", declined: false, ...partial };
}
const tool = (call: ToolCallView): ActivityStep => ({ kind: "tool", id: call.id, call });

const costCenter = view({ id: "call_cc", name: "lookup_cost_center", args: { team: "Platform" }, result: { code: "CC-42" }, resultText: '{"code":"CC-42"}' });
const office = view({ id: "call_2", name: "lookup_office" });

const groupToggle = () => screen.getByRole("button", { name: /Reasoning and tool calls/ });
const stepToggle = (name: RegExp) => screen.getByRole("button", { name });
const details = () => screen.queryByTestId("tool-call-details");

describe("ActivityGroup: header", () => {
  it("is the progress line while the agent works, even before any step", () => {
    renderWithProviders(<ActivityGroup steps={[]} running interrupts={[]} />);
    expect(screen.getByText("Working on your request…")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("is hidden for a finished turn without reasoning or tool calls", () => {
    renderWithProviders(<ActivityGroup steps={[]} running={false} interrupts={[]} />);
    expect(screen.queryByTestId("activity-group")).not.toBeInTheDocument();
  });

  it("names the group and shows how long the agent worked, when known", () => {
    const timed = renderWithProviders(<ActivityGroup steps={[tool(costCenter)]} running={false} durationSeconds={29.6} interrupts={[]} />);
    expect(groupToggle()).toHaveTextContent("Reasoning and tool calls · 30s");
    timed.unmount();
    // Loaded from the server: no timing.
    renderWithProviders(<ActivityGroup steps={[tool(costCenter)]} running={false} interrupts={[]} />);
    expect(groupToggle()).toHaveTextContent(/^Reasoning and tool calls$/);
  });

  it("says when the agent waits for the user", () => {
    renderWithProviders(<ActivityGroup steps={[tool(view({ name: "send_email", status: "awaiting_approval" }))]} running={false} interrupts={[]} />);
    expect(screen.getByRole("button", { name: /Waiting for you/ })).toBeInTheDocument();
  });

  it("formats durations", () => {
    expect(formatDuration(0.2)).toBe("1s");
    expect(formatDuration(59.4)).toBe("59s");
    expect(formatDuration(125)).toBe("2m 05s");
  });
});

describe("ActivityGroup: steps open only on request", () => {
  it("starts collapsed and lists the steps when opened", async () => {
    renderWithProviders(<ActivityGroup steps={[tool(costCenter), tool(office)]} running={false} interrupts={[]} />);
    expect(groupToggle()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText(/Using tool/)).not.toBeInTheDocument();

    await userEvent.click(groupToggle());
    expect(groupToggle()).toHaveAttribute("aria-expanded", "true");
    expect(stepToggle(/Using tool: Lookup Cost Center/)).toHaveTextContent("Completed");
    expect(stepToggle(/Using tool: Lookup Office/)).toBeInTheDocument();
    expect(details()).not.toBeInTheDocument();

    await userEvent.click(groupToggle());
    expect(screen.queryByText(/Using tool/)).not.toBeInTheDocument();
  });

  it("shows a step's raw call on click and hides it again", async () => {
    renderWithProviders(<ActivityGroup steps={[tool(costCenter)]} running={false} interrupts={[]} />);
    await userEvent.click(groupToggle());
    const step = stepToggle(/Using tool: Lookup Cost Center/);
    await userEvent.click(step);

    const panel = details()!;
    expect(step).toHaveAttribute("aria-expanded", "true");
    expect(step).toHaveAttribute("aria-controls", panel.id);
    expect(panel).toHaveTextContent("call_cc");
    expect(within(panel).getByRole("cell", { name: "team" })).toBeInTheDocument();
    expect(within(panel).getByRole("cell", { name: "Platform" })).toBeInTheDocument();
    expect(screen.getAllByText(/"code": "CC-42"/)).toHaveLength(1);

    await userEvent.click(step);
    expect(details()).not.toBeInTheDocument();
  });

  it("keeps each step's state separate", async () => {
    renderWithProviders(<ActivityGroup steps={[tool(costCenter), tool(office)]} running={false} interrupts={[]} />);
    await userEvent.click(groupToggle());
    await userEvent.click(stepToggle(/Lookup Office/));
    expect(screen.getAllByTestId("tool-call-details")).toHaveLength(1);
    expect(details()).toHaveTextContent("call_2");
  });

  it("shows each status, and a registered tool's own wording while it runs", async () => {
    const steps = [
      tool(view({ id: "a", name: "get_recent_emails", status: "running" })),
      tool(view({ id: "b", name: "send_email", status: "awaiting_approval" })),
      tool(view({ id: "c", name: "get_email", status: "error", error: "error" })),
      tool(view({ id: "d", name: "send_email", status: "error", declined: true })),
      tool(view({ id: "e", name: "fetch_document", status: "incomplete" })),
    ];
    renderWithProviders(<ActivityGroup steps={steps} running interrupts={[]} />);
    await userEvent.click(screen.getByRole("button", { name: /Working on your request/ }));
    expect(stepToggle(/Checking your inbox/)).toHaveTextContent("Working");
    expect(stepToggle(/Send Email.*Needs you/)).toBeInTheDocument();
    expect(stepToggle(/Get Email/)).toHaveTextContent("Failed");
    expect(stepToggle(/Send Email.*Declined/)).toBeInTheDocument();
    expect(stepToggle(/Fetch Document/)).toHaveTextContent("Stopped");
  });

  it("shows the interrupt payload of a step waiting for approval", async () => {
    const interrupt: PendingInterrupt = { id: "int-42", kind: "approval", toolCallId: "call_1", value: { type: "tool_approval", name: "send_email" } };
    renderWithProviders(<ActivityGroup steps={[tool(view({ name: "send_email", status: "awaiting_approval" }))]} running={false} interrupts={[interrupt]} />);
    await userEvent.click(screen.getByRole("button", { name: /Waiting for you/ }));
    await userEvent.click(stepToggle(/Send Email/));
    const panel = details()!;
    expect(panel).toHaveTextContent("Interrupt (approval)");
    expect(panel).toHaveTextContent("id int-42");
    expect(panel).toHaveTextContent('"type": "tool_approval"');
    expect(panel).toHaveTextContent("No result yet: waiting for you.");
  });

  it("shows the full error result and the framework's edit note in the details", async () => {
    const note = "Note: a human reviewer replaced this tool call before it ran.";
    const steps = [
      tool(view({ id: "x", name: "send_email", status: "error", resultText: "User rejected the tool call", error: "error", declined: true })),
      tool(view({ id: "y", name: "get_email", result: { ok: true }, resultText: `${note}\n\nTool response:\n{"ok":true}`, resultNote: note })),
    ];
    renderWithProviders(<ActivityGroup steps={steps} running={false} interrupts={[]} />);
    await userEvent.click(groupToggle());
    await userEvent.click(stepToggle(/Send Email/));
    expect(details()).toHaveTextContent("Result (error)");
    await userEvent.click(stepToggle(/Send Email/));
    await userEvent.click(stepToggle(/Get Email/));
    expect(details()).toHaveTextContent(`Note added by the agent framework: ${note}`);
  });

  it("shows reasoning text on request", async () => {
    const steps: ActivityStep[] = [{ kind: "reasoning", id: "r1", text: "The user wants **recent** mail." }, tool(costCenter)];
    renderWithProviders(<ActivityGroup steps={steps} running={false} interrupts={[]} />);
    await userEvent.click(groupToggle());
    expect(screen.queryByText(/The user wants/)).not.toBeInTheDocument();
    await userEvent.click(stepToggle(/^Reasoning$/));
    expect(screen.getByText("recent")).toBeInTheDocument();
  });
});

describe("ActivityGroup: large values", () => {
  const big = { title: "Handbook", content: Array.from({ length: 20000 }, (_, i) => `Line ${i} of the document`).join("\n") };

  async function openStep(call: ToolCallView) {
    renderWithProviders(<ActivityGroup steps={[tool(call)]} running={false} interrupts={[]} />);
    await userEvent.click(groupToggle());
    await userEvent.click(stepToggle(/Using tool/));
  }

  it("shows only the start of a large result until asked", async () => {
    await openStep(view({ name: "fetch_document", result: big, resultText: JSON.stringify(big) }));
    const code = screen.getByText(/"title": "Handbook"/);
    expect(code.textContent!.length).toBeLessThan(2_000);
    await userEvent.click(screen.getByRole("button", { name: /Show all \(\d+ lines, \d+ KB\)/ }));
    expect(screen.getByText(/Line 19999 of the document/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Collapse" }));
    expect(screen.queryByText(/Line 19999 of the document/)).not.toBeInTheDocument();
  });

  it("caps long argument values", async () => {
    await openStep(view({ name: "write_doc", args: { body: "x".repeat(50_000) } }));
    expect(screen.getByRole("cell", { name: /^x+/ }).textContent!.length).toBeLessThan(2_000);
  });
});
