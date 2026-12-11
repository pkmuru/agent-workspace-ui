import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { SkillSpec } from "@/features/skills/skillSchema";
import { SkillInspector } from "./SkillInspector";

const spec: SkillSpec = { name: "contacts", description: "Find people.", instructions: "# Contacts", files: { "references/api.md": "# API" }, tools: [] };

describe("SkillInspector", () => {
  it("shows estimated sizes at first, then the tokenizer's counts", async () => {
    render(
      <MantineProvider>
        <SkillInspector spec={spec} items={[]} catalogTools={[]} canEdit onJump={() => {}} onLink={() => {}} />
      </MantineProvider>,
    );
    // Before the tokenizer has loaded: one token per 4 characters, marked as an estimate.
    expect(screen.getByText("≈ 16 tokens loaded, ≈ 2 more in the file (estimate)")).toBeInTheDocument();

    expect(await screen.findByText("14 tokens loaded, 2 more in the file", undefined, { timeout: 20_000 })).toBeInTheDocument();
    expect(screen.getByText("In every conversation, in the list of skills (5 tokens):")).toBeInTheDocument();
  }, 30_000);
});
