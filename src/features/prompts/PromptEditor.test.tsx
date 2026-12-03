import { MantineProvider } from "@mantine/core";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Ref } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PromptEditor } from "./PromptEditor";
import type { PromptEntry, PromptList, PromptPreview } from "./promptSchema";
import { emptyPromptsRoute, type PromptsRoute } from "./promptsRoute";

// CodeMirror is unreliable in jsdom: a textarea stands in for it.
vi.mock("@/ui/CodeEditor", async () => {
  const { useImperativeHandle } = await import("react");
  return {
    CodeEditor: ({ value, onChange, ariaLabel, readOnly, ref }: {
      value: string;
      onChange: (v: string) => void;
      ariaLabel: string;
      readOnly?: boolean;
      ref?: Ref<{ insertText: (text: string) => void }>;
    }) => {
      useImperativeHandle(ref, () => ({ insertText: (text: string) => onChange(value + text) }));
      return <textarea aria-label={ariaLabel} value={value} readOnly={readOnly} onChange={(e) => onChange(e.currentTarget.value)} />;
    },
  };
});
vi.mock("@/auth/AuthContext", () => ({ useAuth: () => ({ user: { id: "me" } }) }));

// The server data: what the hooks would answer, set per test.
const server = vi.hoisted(() => ({
  list: null as unknown,
  preview: null as unknown,
  asked: [] as unknown[],
  actions: { save: vi.fn(), publish: vi.fn(), unpublish: vi.fn(), restore: vi.fn(), remove: vi.fn(), busy: false },
}));
vi.mock("./usePrompts", () => ({
  usePromptList: () => ({ data: server.list, error: null, isPending: false, refetch: vi.fn() }),
  usePromptRevisions: () => ({ data: [], error: null, isPending: false }),
  usePromptPreview: (template: string, agentId: string, enabled: boolean) => {
    server.asked = [template, agentId, enabled];
    return { data: enabled ? server.preview : undefined, error: null, stale: false, refetch: vi.fn() };
  },
  usePromptActions: () => server.actions,
}));

const stored = (name: string, template: string, published: string | null = null): PromptEntry => ({
  name,
  draft: { name, template },
  published: published === null ? null : { name, template: published },
  state: published === null ? "draft" : published === template ? "published" : "changed",
  updatedBy: "oid-1", updatedByName: "Anna Admin", updatedAt: "2026-12-01T10:00:00Z",
  publishedBy: published === null ? null : "oid-1", publishedByName: published === null ? null : "Anna Admin", publishedAt: published === null ? null : "2026-12-01T11:00:00Z",
});
const listOf = (...items: PromptEntry[]): PromptList => ({ items, builtinTemplate: "BUILT-IN {{ tools }}", fields: { tools: "Every tool the agents get.", "agent.id": "The agent's id." } });
const text = (value: string, problems: PromptPreview["problems"] = []): PromptPreview => ({ text: value, length: value.length, limit: 30_000, problems });

const go = vi.fn();
const agents = [{ id: "workspace", name: "Workspace" }, { id: "helpdesk", name: "Helpdesk" }];

function show(name: string, over: { canEdit?: boolean; route?: Partial<PromptsRoute> } = {}) {
  return render(
    <MantineProvider>
      <PromptEditor route={{ ...emptyPromptsRoute(), name, ...over.route }} go={go} canEdit={over.canEdit ?? true} readOnlyReason="You are not a catalog admin." agents={agents} />
    </MantineProvider>,
  );
}
const template = () => screen.getByLabelText<HTMLTextAreaElement>(/Prompt template of/);

beforeEach(() => {
  vi.clearAllMocks();
  server.list = listOf();
  server.preview = text("## Your tools\n- contacts_search");
});

describe("PromptEditor", () => {
  it("opens an agent without a template on what writes its prompt now, and creates it with Save draft", async () => {
    server.list = listOf(stored("default", "DRAFT D", "PUBLISHED D"));
    server.actions.save.mockResolvedValue(stored("workspace", "PUBLISHED D"));
    show("workspace");
    expect(template().value).toBe("PUBLISHED D");
    expect(screen.getByText("No template of its own")).toBeInTheDocument();
    expect(screen.getByText(/its prompt is written by the default template/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(server.actions.save).toHaveBeenCalledWith({ name: "workspace", template: "PUBLISHED D" });
  });

  it("shows the text the API writes, for that agent, and its length", () => {
    server.list = listOf(stored("workspace", "T {{ tools }}", "T {{ tools }}"));
    show("workspace");
    expect(server.asked).toEqual(["T {{ tools }}", "workspace", true]);
    expect(screen.getByLabelText("The prompt text")).toHaveTextContent("## Your tools - contacts_search");
    expect(screen.getByText("31 / 30,000 characters")).toBeInTheDocument();
    expect(screen.getByText("Published")).toBeInTheDocument();
    // What is published is the draft: nothing to save or publish.
    expect(screen.getByRole("button", { name: "Save draft" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Publish…" })).toBeDisabled();
  });

  it("inserts a field where the author clicks it, and the template is unsaved then", async () => {
    server.list = listOf(stored("workspace", "Tools: "));
    show("workspace");
    await userEvent.click(screen.getByRole("button", { name: "Insert agent.id" }));
    expect(template().value).toBe("Tools: {{ agent.id }}");
    expect(screen.getByText("Unsaved changes")).toBeInTheDocument();
  });

  it("shows what the API refuses instead of a text, and does not publish it", async () => {
    server.list = listOf(stored("workspace", "{{ tool.nam }}"));
    server.preview = text("", [{ field: "template", message: "Line 1: 'tool' is not a name a template may use." }]);
    show("workspace");
    expect(screen.getByRole("alert")).toHaveTextContent("Line 1: 'tool' is not a name a template may use.");
    expect(screen.queryByLabelText("The prompt text")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Publish…" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(server.actions.publish).not.toHaveBeenCalled();
  });

  it("does not ask the API about an empty template", async () => {
    server.list = listOf(stored("workspace", "x"));
    show("workspace");
    await userEvent.clear(template());
    expect(server.asked[2]).toBe(false);
    expect(screen.getByRole("alert")).toHaveTextContent("The template is empty.");
  });

  it("saves unsaved edits, asks, and then publishes", async () => {
    server.list = listOf(stored("workspace", "A"));
    server.actions.save.mockResolvedValue(stored("workspace", "AB"));
    server.actions.publish.mockResolvedValue(stored("workspace", "AB", "AB"));
    show("workspace");
    await userEvent.type(template(), "B");
    await userEvent.click(screen.getByRole("button", { name: "Publish…" }));
    expect(server.actions.save).toHaveBeenCalledWith({ name: "workspace", template: "AB" });
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("The prompt of workspace is written by this template from its next request");
    await userEvent.click(within(dialog).getByRole("button", { name: "Publish" }));
    expect(server.actions.publish).toHaveBeenCalledWith("workspace");
  });

  it("writes the default template's text for the agent that is chosen", () => {
    server.list = listOf(stored("default", "D", "D"));
    show("default");
    expect(server.asked).toEqual(["D", "default", true]);
    expect(screen.getByText("Writes the prompt of every agent without a published template of its own.")).toBeInTheDocument();
    // Mantine's Select: the chosen agent is its input's text.
    expect(screen.getAllByDisplayValue("default").length).toBeGreaterThan(0);
  });

  it("is read-only without edit rights: no actions and no preview", () => {
    server.list = listOf(stored("workspace", "T", "T"));
    show("workspace", { canEdit: false });
    expect(template()).toHaveAttribute("readonly");
    expect(screen.getByText("Read-only: You are not a catalog admin.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save draft" })).toBeNull();
    expect(server.asked[2]).toBe(false);
    expect(screen.getByText(/Only a catalog admin/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Insert tools" })).toBeDisabled();
  });

  it("refuses a name the API would refuse", () => {
    show("published");
    expect(screen.getByText('"published" cannot be a template\'s name')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Prompt template of/)).toBeNull();
  });
});
