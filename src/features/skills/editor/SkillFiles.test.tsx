import { MantineProvider } from "@mantine/core";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { SkillSpec } from "@/features/skills/skillSchema";
import { SkillFiles } from "./SkillFiles";
import { FilePane } from "./SkillPane";
import { SKILL_MD, useSkillEditor } from "./useSkillEditor";

// CodeMirror is unreliable in jsdom: a plain textarea stands in for it.
vi.mock("@/ui/CodeEditor", () => ({
  CodeEditor: ({ value, onChange, ariaLabel, readOnly }: { value: string; onChange: (v: string) => void; ariaLabel: string; readOnly?: boolean }) => (
    <textarea aria-label={ariaLabel} value={value} readOnly={readOnly} onChange={(e) => onChange(e.currentTarget.value)} />
  ),
}));

const saved: SkillSpec = { name: "contacts", description: "Find people.", instructions: "# Contacts", files: { "references/api.md": "# API" }, tools: [] };

/** The files column and the open file, on a draft held as the editor holds it. */
function Harness() {
  const editor = useSkillEditor(saved);
  const [open, setOpen] = useState(SKILL_MD);
  return (
    <MantineProvider>
      <SkillFiles files={editor.spec.files} active={open} dirtyFiles={editor.dirtyFiles} canEdit onOpen={setOpen}
        onAdd={(path, text) => {
          editor.setFile(path, text);
          setOpen(path);
        }}
        onRename={(from, to) => {
          editor.renameFile(from, to);
          if (open === from) setOpen(to);
        }}
        onDelete={(path) => {
          editor.deleteFile(path);
          if (open === path) setOpen(SKILL_MD);
        }} />
      {open !== SKILL_MD && <FilePane path={open} text={editor.spec.files[open]} canEdit onChange={(text) => editor.setFile(open, text)} />}
    </MantineProvider>
  );
}

describe("the editor's files column", () => {
  it("adds, edits, renames and deletes files, marking unsaved ones", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    expect(screen.getByRole("button", { name: "SKILL.md" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "references/api.md" })).toBeInTheDocument();

    // Add: a new file is unsaved and opens.
    await user.click(screen.getByRole("button", { name: "Add file" }));
    await user.type(screen.getByLabelText("Path"), "templates/reply.md");
    await user.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByRole("button", { name: "templates/reply.md (unsaved changes)" })).toBeInTheDocument();
    expect(screen.getByLabelText("Text of templates/reply.md")).toBeInTheDocument();

    // A path the API refuses is not accepted.
    await user.click(screen.getByRole("button", { name: "Add file" }));
    await user.type(screen.getByLabelText("Path"), "../up.md");
    expect(screen.getByRole("button", { name: "Add" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    // Edit: the saved file gets the dot.
    await user.click(screen.getByRole("button", { name: "references/api.md" }));
    await user.type(screen.getByLabelText("Text of references/api.md"), "\nMore.");
    expect(screen.getByRole("button", { name: "references/api.md (unsaved changes)" })).toBeInTheDocument();

    // Rename: the open file follows.
    await user.click(screen.getByRole("button", { name: "Actions for references/api.md" }));
    await user.click(await screen.findByRole("menuitem", { name: "Rename…" }));
    const path = screen.getByLabelText("Path");
    await user.clear(path);
    await user.type(path, "references/rest.md");
    await user.click(screen.getByRole("button", { name: "Rename" }));
    expect(screen.queryByRole("button", { name: /references\/api\.md/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "references/rest.md (unsaved changes)" })).toBeInTheDocument();
    expect(screen.getByLabelText("Text of references/rest.md")).toHaveValue("# API\nMore.");

    // Delete, after confirming.
    await user.click(screen.getByRole("button", { name: "Actions for templates/reply.md" }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete…" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    expect(screen.queryByRole("button", { name: /templates\/reply\.md/ })).not.toBeInTheDocument();
  });
});
