import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentInfo } from "@/features/agents/useAssistants";
import type { MessageReference } from "@/lib/agent-server/agentTypes";
import type { M365Mentions } from "./AgentChooser";
import { Composer } from "./Composer";
import type { SkillControls } from "./ContextChips";
import type { ContextItem, ContextSource } from "./contextSources";
import { type SkillChange, skillRow, toggleSkill, updateSkills } from "./skillSelection";

const jane: MessageReference = { kind: "person", id: "u123", displayName: "Jane Smith", email: "jane.smith@example.com" };

/** Stub tabs: fixed items, filtered by the query, no requests. */
const stubSource = (key: string, scope: ContextSource["scope"], all: ContextItem[]): ContextSource => ({
  key,
  label: key === "skills" ? "Skills" : "Contacts",
  icon: () => null,
  scope,
  availableFor: () => true,
  useItems: (query) => ({ items: all.filter((i) => i.title.toLowerCase().includes(query.toLowerCase())), loading: false, empty: "Nothing" }),
});
const SOURCES = [
  stubSource("skills", "conversation", [
    { id: "contacts", title: "contacts", detail: "Find people." },
    { id: "email-style", title: "email-style", detail: "House style." },
  ]),
  stubSource("contacts", "message", [{ id: jane.id, title: jane.displayName, reference: jane }]),
];
const agent: AgentInfo = { id: "a1", graphId: "workspace", name: "Workspace", isDefault: true, color: "gray", suggestions: [], skillsAgentId: "workspace" };

/** The composer with skill chips held as ChatView holds them. */
function Harness({ onSend, mentions }: { onSend: (text: string, references: MessageReference[]) => void; mentions?: M365Mentions }) {
  const [change, setChange] = useState<SkillChange | null>(null);
  const row = skillRow(change, undefined, { version: 1, items: [], defaultSkills: [] });
  const skills: SkillControls = {
    row,
    toggle: (name) => setChange({ selection: toggleSkill(row, name), sent: false }),
    resetToDefaults: () => setChange({ selection: { mode: "defaults" }, sent: false }),
    update: () => setChange({ selection: updateSkills(row), sent: false }),
  };
  return (
    <MantineProvider env="test">
      <Composer running={false} blocked={false} onSend={onSend} onStop={() => {}} agent={agent} sources={SOURCES} skills={skills} mentions={mentions} />
    </MantineProvider>
  );
}

function setup() {
  const onSend = vi.fn();
  const user = userEvent.setup();
  render(<Harness onSend={onSend} />);
  return { user, onSend, box: screen.getByLabelText("Message") as HTMLTextAreaElement };
}
const menu = () => screen.queryByTestId("context-menu");

beforeEach(() => sessionStorage.clear());

describe("the composer's / menu", () => {
  it("opens on / at the start or after a space, not inside a word", async () => {
    const { user, box } = setup();
    await user.type(box, "and/or");
    expect(menu()).not.toBeInTheDocument();
    await user.type(box, " /");
    expect(menu()).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Skills" })).toHaveAttribute("aria-selected", "true");
    expect(box).toHaveFocus();
  });

  it("opens on the first tab again after another tab was used", async () => {
    const { user, box } = setup();
    await user.type(box, "/");
    await user.keyboard("{Tab}");
    expect(screen.getByRole("tab", { name: "Contacts" })).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{Escape}");
    await user.type(box, " /");
    expect(screen.getByRole("tab", { name: "Skills" })).toHaveAttribute("aria-selected", "true");
  });

  it("switches tabs with Tab and Shift+Tab", async () => {
    const { user, box } = setup();
    await user.type(box, "/");
    await user.keyboard("{Tab}");
    expect(screen.getByRole("tab", { name: "Contacts" })).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{Shift>}{Tab}{/Shift}");
    expect(screen.getByRole("tab", { name: "Skills" })).toHaveAttribute("aria-selected", "true");
    expect(box).toHaveFocus();
  });

  it("adds a skill chip on Enter and removes the /query", async () => {
    const { user, box } = setup();
    await user.type(box, "Please /emai");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    await user.keyboard("{Enter}");
    expect(box).toHaveValue("Please ");
    expect(menu()).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove skill email-style" })).toBeInTheDocument();

    // Enter on an added skill removes it again.
    await user.type(box, "/emai");
    expect(screen.getByLabelText("Added")).toBeInTheDocument();
    await user.keyboard("{Enter}");
    expect(screen.queryByRole("button", { name: "Remove skill email-style" })).not.toBeInTheDocument();
    expect(screen.getByText("Use defaults")).toBeInTheDocument();
  });

  it("puts a person's name in the text, adds a chip and sends the reference", async () => {
    const { user, box, onSend } = setup();
    await user.type(box, "Email /");
    await user.keyboard("{Tab}");
    await user.type(box, "jan");
    await user.keyboard("{Enter}");
    expect(box).toHaveValue("Email Jane Smith ");
    expect(screen.getByRole("button", { name: "Remove reference to Jane Smith" })).toBeInTheDocument();

    await user.type(box, "the Q3 summary{Enter}");
    expect(onSend).toHaveBeenCalledWith("Email Jane Smith the Q3 summary", [jane], undefined);
    expect(screen.queryByRole("button", { name: "Remove reference to Jane Smith" })).not.toBeInTheDocument();
  });

  it("closes on Esc and leaves the typed text", async () => {
    const { user, box, onSend } = setup();
    await user.type(box, "/co");
    expect(menu()).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(menu()).not.toBeInTheDocument();
    expect(box).toHaveValue("/co");
    expect(onSend).not.toHaveBeenCalled();
  });

  it("opens from the / button", async () => {
    const { user, box } = setup();
    await user.click(screen.getByRole("button", { name: "Add skills and people" }));
    expect(menu()).toBeInTheDocument();
    expect(box).toHaveValue("/");
  });
});

const hr = { id: "T_1", name: "HR Assistant", provider: "Contoso HR" };
const policy = { id: "T_2", name: "Policy Bot", provider: null, description: "Company policies" };

function setupAgents(over: Partial<M365Mentions> = {}) {
  const onSend = vi.fn();
  const onNewChat = vi.fn();
  const user = userEvent.setup();
  render(<Harness onSend={onSend} mentions={{ agents: [hr, policy], loading: false, askHere: true, onNewChat, ...over }} />);
  return { user, onSend, onNewChat, box: screen.getByLabelText("Message") as HTMLTextAreaElement };
}
const chooser = () => screen.queryByRole("dialog", { name: "Ask a Microsoft 365 agent" });
const search = () => screen.getByRole("textbox", { name: "Search agents" });

describe("the composer's @ chooser", () => {
  it("sends the next message to the agent chosen, in this chat", async () => {
    const { user, box, onSend } = setupAgents();
    await user.type(box, "@");
    expect(chooser()).toBeInTheDocument();
    await user.type(search(), "hr");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    await user.keyboard("{Enter}");
    expect(chooser()).not.toBeInTheDocument();
    expect(box).toHaveValue("");
    expect(box).toHaveAttribute("placeholder", "Message HR Assistant");

    await user.type(box, "Who approves leave?{Enter}");
    expect(onSend).toHaveBeenCalledWith("Who approves leave?", [], hr);
    // One message only: the next goes to the chat's own agent.
    expect(screen.queryByRole("button", { name: "Don't send to HR Assistant" })).not.toBeInTheDocument();
  });

  it("shows who made each agent and what it does", async () => {
    const { user } = setupAgents();
    await user.click(screen.getByRole("button", { name: "Ask a Microsoft 365 agent" }));
    expect(screen.getByText("by Contoso HR")).toBeInTheDocument();
    expect(screen.getByText("Company policies")).toBeInTheDocument();
  });

  it("can take the agent off the message again", async () => {
    const { user, box, onSend } = setupAgents();
    await user.click(screen.getByRole("button", { name: "Ask a Microsoft 365 agent" }));
    await user.click(screen.getByRole("button", { name: "Ask Policy Bot here" }));
    await user.click(screen.getByRole("button", { name: "Don't send to Policy Bot" }));
    await user.type(box, "Hi{Enter}");
    expect(onSend).toHaveBeenCalledWith("Hi", [], undefined);
  });

  it("starts a new chat with the agent on Shift+Enter, taking the text along", async () => {
    const { user, box, onNewChat, onSend } = setupAgents();
    await user.type(box, "Who approves leave? @");
    await user.type(search(), "hr");
    await user.keyboard("{Shift>}{Enter}{/Shift}");
    expect(onNewChat).toHaveBeenCalledWith(hr, "Who approves leave?");
    expect(box).toHaveValue("");
    expect(onSend).not.toHaveBeenCalled();
  });

  it("starts a new chat from the row's button", async () => {
    const { user, box, onNewChat } = setupAgents();
    await user.type(box, "Hi @");
    await user.click(screen.getByRole("button", { name: "New chat with Policy Bot" }));
    expect(onNewChat).toHaveBeenCalledWith(policy, "Hi");
  });

  it("only starts new chats where the chat's agent can't ask one", async () => {
    const { user, box, onNewChat } = setupAgents({ askHere: false });
    await user.type(box, "@");
    expect(screen.getByText(/choose one to start a new chat with it/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ask HR Assistant here" })).not.toBeInTheDocument();
    await user.keyboard("{Enter}");
    expect(onNewChat).toHaveBeenCalledWith(hr, "");
  });

  it("asks only the chat's own agent here: one agent per chat", async () => {
    const { user, box, onNewChat } = setupAgents({ chatAgentId: "T_2" });
    await user.type(box, "@");
    expect(screen.getByText(/This chat is with Policy Bot/)).toBeInTheDocument();
    // The chat's agent comes first.
    expect(screen.getAllByRole("option")[0]).toHaveTextContent("Policy Bot");
    expect(screen.getByRole("button", { name: "Ask Policy Bot here" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ask HR Assistant here" })).not.toBeInTheDocument();
    await user.type(search(), "hr{Enter}");
    expect(onNewChat).toHaveBeenCalledWith(hr, "");
  });

  it("closes on Esc and leaves the @ typed", async () => {
    const { user, box, onNewChat } = setupAgents();
    await user.type(box, "Mail @");
    await user.keyboard("{Escape}");
    expect(chooser()).not.toBeInTheDocument();
    expect(box).toHaveValue("Mail @");
    expect(onNewChat).not.toHaveBeenCalled();
  });

  it("doesn't open inside an email address, nor without agents to offer", async () => {
    const { user, box } = setupAgents();
    await user.type(box, "Mail jane@example.com");
    expect(chooser()).not.toBeInTheDocument();

    render(<Harness onSend={vi.fn()} />);
    await user.type(screen.getAllByLabelText("Message")[1], "@");
    expect(chooser()).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Ask a Microsoft 365 agent" })).toHaveLength(1);
  });
});
