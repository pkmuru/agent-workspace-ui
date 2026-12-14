import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { CatalogTool, SkillEntry, SkillSpec } from "@/features/skills/skillSchema";
import { SkillOverview } from "./SkillOverview";
import { SKILL_MD } from "./useSkillEditor";

const draft: SkillSpec = {
  name: "contacts",
  description: "Find people in the directory.",
  instructions: "# Contacts\n\nSearch by name first.",
  files: { "references/api.md": "# API notes", "data/fields.json": "{\"id\": 1}" },
  tools: ["contacts_search"],
};
const catalogTools: CatalogTool[] = [{ name: "contacts_search", description: "Search the directory.", agentDescription: "Search the directory.\n\nUse this tool when:\nThe user names a colleague.", enabled: true, state: "published" }];

function entryOf(over: Partial<SkillEntry> = {}): SkillEntry {
  return {
    name: "contacts", description: draft.description, state: "published", publishedRevision: 3, tools: draft.tools,
    updatedBy: "u1", updatedByName: "Anna", updatedAt: "2026-11-01T10:00:00Z",
    publishedBy: "u1", publishedByName: "Anna", publishedAt: "2026-11-01T10:00:00Z",
    draft, published: draft, ...over,
  };
}

const onChanges = vi.fn();

/** The Overview with the open file kept in state, as the URL keeps it in the app. */
function Harness({ entry }: { entry: SkillEntry }) {
  const [openFile, setOpenFile] = useState(SKILL_MD);
  return (
    <MantineProvider>
      <SkillOverview entry={entry} spec={entry.draft} dirtyFiles={new Set()} nav={{ openFile, openPath: setOpenFile, jump: () => {} }}
        catalogTools={catalogTools} agentIds={["research-agent"]} onChanges={onChanges} />
    </MantineProvider>
  );
}

describe("SkillOverview", () => {
  it("shows the skill to read, with nothing to type in", () => {
    render(<Harness entry={entryOf()} />);
    expect(screen.getByText("Find people in the directory.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Contacts" })).toBeInTheDocument();
    expect(screen.getAllByText("contacts_search").length).toBeGreaterThan(0);
    expect(screen.getByText("research-agent")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    // The draft is what is published: no version to choose.
    expect(screen.queryByText("Published v3")).not.toBeInTheDocument();
  });

  it("opens a file from the list, markdown rendered and other files as text, and goes back to SKILL.md", async () => {
    const user = userEvent.setup();
    render(<Harness entry={entryOf()} />);
    await user.click(screen.getByRole("button", { name: "references/api.md" }));
    expect(screen.getByRole("heading", { name: "API notes" })).toBeInTheDocument();
    expect(screen.queryByText("Find people in the directory.")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "data/fields.json" }));
    expect(screen.getByText("{\"id\": 1}")).toBeInTheDocument();

    await user.click(screen.getAllByRole("button", { name: SKILL_MD })[0]);
    expect(screen.getByText("Find people in the directory.")).toBeInTheDocument();
  });

  it("shows the draft first when it differs from what is published, and the published revision on request", async () => {
    const user = userEvent.setup();
    render(<Harness entry={entryOf({ state: "changed", published: { ...draft, description: "Old description.", files: {} } })} />);
    expect(screen.getByText("Find people in the directory.")).toBeInTheDocument();
    expect(screen.getByText(/new conversations still get v3/)).toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: "Published v3" }));
    expect(screen.getByText("Old description.")).toBeInTheDocument();
    expect(screen.queryByText("Find people in the directory.")).not.toBeInTheDocument();
    // The published revision has no files: no list to open one from.
    expect(screen.queryByRole("button", { name: "references/api.md" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "See the changes" }));
    expect(onChanges).toHaveBeenCalledOnce();
  });
});
