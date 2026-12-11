import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import type { SkillEntry, SkillSpec } from "@/features/skills/skillSchema";
import { EditorHeader } from "./EditorHeader";

// WhoWhen asks who is signed in, to say "you".
vi.mock("@/auth/AuthContext", () => ({ useAuth: () => ({ user: { id: "me" } }) }));

const spec: SkillSpec = { name: "contacts", description: "Find people.", instructions: "# Contacts", files: {}, tools: [] };
const entry: SkillEntry = {
  name: "contacts", description: spec.description, state: "published", publishedRevision: 3, tools: [],
  updatedBy: "u1", updatedByName: "Anna", updatedAt: "2026-11-01T10:00:00Z",
  publishedBy: "u1", publishedByName: "Anna", publishedAt: "2026-11-01T10:00:00Z",
  draft: spec, published: spec,
};

const on = { onBack: vi.fn(), onTab: vi.fn(), onEdit: vi.fn(), onDone: vi.fn(), onSave: vi.fn(), onPublish: vi.fn(), onDuplicate: vi.fn(), onUnpublish: vi.fn(), onDelete: vi.fn() };

function show(over: Partial<ComponentProps<typeof EditorHeader>> = {}) {
  render(
    <MantineProvider>
      <EditorHeader entry={entry} state="published" dirty={false} canEdit readOnlyReason="Catalog admins only." tab="view"
        changes={null} revisionCount={0} saving={false} {...on} {...over} />
    </MantineProvider>,
  );
}

const button = (name: string) => screen.queryByRole("button", { name });

describe("EditorHeader", () => {
  it("offers only Edit when a published skill is read", async () => {
    show();
    expect(screen.getByRole("tab", { name: "Overview" })).toBeInTheDocument();
    expect(button("Save draft")).not.toBeInTheDocument();
    expect(button("Publish…")).not.toBeInTheDocument();
    expect(button("Done")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(on.onEdit).toHaveBeenCalledOnce();
  });

  it("offers Publish… when the draft read is not what is published", () => {
    show({ state: "draft" });
    expect(button("Publish…")).toBeEnabled();
    expect(button("Save draft")).not.toBeInTheDocument();
  });

  it("keeps Save draft in reach when the editor was left with unsaved edits", () => {
    show({ state: "changed", dirty: true });
    expect(button("Save draft")).toBeEnabled();
    expect(button("Edit")).toBeInTheDocument();
  });

  it("shows Done, Save draft and Publish… in the editor", async () => {
    show({ tab: "edit" });
    expect(screen.getByRole("tab", { name: "Edit" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Overview" })).not.toBeInTheDocument();
    expect(button("Edit")).not.toBeInTheDocument();
    expect(button("Save draft")).toBeDisabled();
    expect(button("Publish…")).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(on.onDone).toHaveBeenCalledOnce();
  });

  it("has no actions without edit rights, and says why", () => {
    show({ canEdit: false });
    expect(button("Edit")).not.toBeInTheDocument();
    expect(button("More actions")).not.toBeInTheDocument();
    expect(screen.getByText("Read-only: Catalog admins only.")).toBeInTheDocument();
  });
});
