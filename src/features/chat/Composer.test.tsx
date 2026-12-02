import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentInfo } from "@/features/agents/useAssistants";
import type { MessageReference } from "@/lib/agent-server/agentTypes";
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
function Harness({ onSend }: { onSend: (text: string, references: MessageReference[]) => void }) {
  const [change, setChange] = useState<SkillChange | null>(null);
  const row = skillRow(change, undefined, { version: 1, items: [], defaultSkills: [] });
  const skills: SkillControls = {
    row,
    toggle: (name) => setChange({ selection: toggleSkill(row, name), sent: false }),
    resetToDefaults: () => setChange({ selection: { mode: "defaults" }, sent: false }),
    update: () => setChange({ selection: updateSkills(row), sent: false }),
  };
  return (
    <MantineProvider>
      <Composer running={false} blocked={false} onSend={onSend} onStop={() => {}} agent={agent} sources={SOURCES} skills={skills} />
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
    expect(onSend).toHaveBeenCalledWith("Email Jane Smith the Q3 summary", [jane]);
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
