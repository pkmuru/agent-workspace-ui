import { MantineProvider } from "@mantine/core";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type Ref, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { ReferenceKind } from "@/features/skills/spec/skillReferences";
import type { CatalogTool, SkillSpec, SkillSummary } from "@/features/skills/skillSchema";
import { EditTab } from "./EditTab";
import { SKILL_MD, useSkillEditor } from "./useSkillEditor";

// CodeMirror is unreliable in jsdom: a textarea stands in for it, and records what the drawer inserts.
const { inserted } = vi.hoisted(() => ({ inserted: [] as string[] }));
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
      useImperativeHandle(ref, () => ({
        insertText: (text: string) => {
          inserted.push(text);
          onChange(value + text);
        },
      }));
      return <textarea aria-label={ariaLabel} value={value} readOnly={readOnly} onChange={(e) => onChange(e.currentTarget.value)} />;
    },
  };
});

const saved: SkillSpec = { name: "contacts", description: "Find people.", instructions: "# Contacts\n", files: { "references/api.md": "# API" }, tools: [] };
const catalogTools: CatalogTool[] = [
  { name: "orders_get", description: "Get one order.", not_for: "Listing orders.", agentDescription: "Get one order.\n\nDo not use this tool for:\nListing orders.", enabled: true, state: "published" },
  { name: "insights_get", description: "Client insights.", agentDescription: "Client insights.", enabled: true, state: "draft" },
];
const skills = [
  { name: "contacts", description: "Find people.", state: "published" },
  { name: "kyc", description: "Know your client.", state: "published" },
] as SkillSummary[];

/** The Edit tab with the References drawer open, on a draft held as the editor holds it. */
function Harness({ canEdit = true, tab = "tools" }: { canEdit?: boolean; tab?: ReferenceKind }) {
  const editor = useSkillEditor(saved);
  const [refs, setRefs] = useState<ReferenceKind | null>(tab);
  return (
    <MantineProvider env="test">
      <EditTab editor={editor} items={[]} nav={{ openFile: SKILL_MD, openPath: () => {}, jump: () => {} }} canEdit={canEdit} readOnlyReason="Only catalog admins."
        refs={refs} onRefs={setRefs} known={{ tools: catalogTools, skills }} />
    </MantineProvider>
  );
}

const row = (name: string) => screen.getByRole("group", { name });
const linkedChip = (name: string) => screen.queryByRole("button", { name: `Unlink ${name}` });

describe("References drawer", () => {
  it("inserts a catalog tool's name at the cursor and links it", async () => {
    inserted.length = 0;
    render(<Harness />);
    expect(linkedChip("orders_get")).toBeNull();
    await userEvent.click(within(row("orders_get")).getByRole("button", { name: "Insert" }));
    expect(inserted).toEqual(["`orders_get`"]);
    expect(screen.getByLabelText("Instructions")).toHaveValue("# Contacts\n`orders_get`");
    expect(linkedChip("orders_get")).toBeInTheDocument();
    // Linked now: the row offers Unlink, and inserting again links nothing more.
    expect(within(row("orders_get")).getByRole("button", { name: "Unlink" })).toBeInTheDocument();
  });

  it("shows a tool's Not for under its description", () => {
    render(<Harness />);
    expect(within(row("orders_get")).getByText("Not for: Listing orders.")).toBeInTheDocument();
  });

  it("links and unlinks without touching the text", async () => {
    render(<Harness />);
    await userEvent.click(within(row("insights_get")).getByRole("button", { name: "Link" }));
    expect(linkedChip("insights_get")).toBeInTheDocument();
    expect(within(row("insights_get")).getByText("Draft")).toBeInTheDocument();
    await userEvent.click(within(row("insights_get")).getByRole("button", { name: "Unlink" }));
    expect(linkedChip("insights_get")).toBeNull();
    expect(screen.getByLabelText("Instructions")).toHaveValue("# Contacts\n");
  });

  it("adds a tool by name, refusing a bad one", async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole("button", { name: "Add a tool by name" }));
    await userEvent.type(screen.getByLabelText("Tool name"), "bad name");
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByText(/Letters, digits, _ and - only/)).toBeInTheDocument();
    expect(linkedChip("bad name")).toBeNull();

    await userEvent.clear(screen.getByLabelText("Tool name"));
    await userEvent.type(screen.getByLabelText("Tool name"), "mcp_own{Enter}");
    expect(linkedChip("mcp_own")).toBeInTheDocument();
    expect(within(row("mcp_own")).getByText("not in the tool catalog")).toBeInTheDocument();
  });

  it("inserts a skill as a mention and a file as a link", async () => {
    inserted.length = 0;
    render(<Harness tab="skills" />);
    expect(screen.queryByRole("group", { name: "contacts" })).toBeNull(); // not this skill
    await userEvent.click(within(row("kyc")).getByRole("button", { name: "Insert" }));
    await userEvent.click(screen.getByRole("tab", { name: /Files/ }));
    await userEvent.click(within(row("references/api.md")).getByRole("button", { name: "Insert" }));
    expect(inserted).toEqual(["the `kyc` skill", "[references/api.md](references/api.md)"]);
    expect(screen.queryByRole("button", { name: /Unlink/ })).toBeNull(); // neither links a tool
  });

  it("filters the tab by name and description, and Enter inserts the highlighted row", async () => {
    inserted.length = 0;
    render(<Harness />);
    await userEvent.type(screen.getByLabelText("Search tools"), "insights");
    expect(screen.queryByRole("group", { name: "orders_get" })).toBeNull();
    expect(row("insights_get")).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("Search tools"));
    await userEvent.type(screen.getByLabelText("Search tools"), "one order{Enter}");
    expect(inserted).toEqual(["`orders_get`"]);
  });

  it("can be browsed read-only, with every action disabled", async () => {
    render(<Harness canEdit={false} />);
    expect(within(row("orders_get")).getByRole("button", { name: "Insert" })).toBeDisabled();
    expect(within(row("orders_get")).getByRole("button", { name: "Link" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Add a tool by name" })).toBeDisabled();
    await userEvent.click(screen.getByRole("tab", { name: /Skills/ }));
    expect(within(row("kyc")).getByRole("button", { name: "Insert" })).toBeDisabled();
  });
});
