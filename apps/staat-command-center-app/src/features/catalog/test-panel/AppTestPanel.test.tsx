import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { CatalogEntry } from "@/features/catalog/spec/catalogSchema";
import { AppTestPanel, parseArgs, startingArgs } from "./AppTestPanel";

// The preview is tested on its own (mcp-apps/AppPreview.test.tsx): here a stand-in records its props.
const fake = vi.hoisted(() => ({ previews: [] as Array<Record<string, any>> }));
vi.mock("@/features/mcp-apps/AppPreview", () => ({
  AppPreview: (props: Record<string, any>) => {
    fake.previews.push(props);
    return <div data-testid="preview" />;
  },
}));

const showContacts: CatalogEntry = {
  name: "show_contacts",
  draft: {},
  published: { input_schema: { type: "object", properties: { text: { type: "string", examples: ["gavinski"] } } }, app: "contacts" },
  state: "published", updatedBy: "u", updatedByName: "", updatedAt: "2026-12-01T10:00:00Z", publishedBy: null, publishedByName: null, publishedAt: null, agentDescription: null,
};
const contacts = { name: "contacts", title: "Contacts", html_url: "http://localhost:5174/contacts/index.html", enabled: true };

function panel(props: Partial<Parameters<typeof AppTestPanel>[0]> = {}) {
  fake.previews.length = 0;
  const onTestTool = vi.fn();
  render(
    <MantineProvider env="test">
      <AppTestPanel name="contacts" published={contacts} changed={false} openers={[showContacts]} focusOnMount={false} onTestTool={onTestTool} {...props} />
    </MantineProvider>,
  );
  return { onTestTool };
}

describe("the App catalog's Test", () => {
  it("starts with the examples of the tool that opens the app, and opens the published app with them", async () => {
    panel();
    expect(screen.getByLabelText(/Arguments \(JSON\)/)).toHaveValue('{\n  "text": "gavinski"\n}');
    await userEvent.click(screen.getByRole("button", { name: "Open the app" }));
    expect(fake.previews.at(-1)).toMatchObject({
      uri: "ui://staat/contacts", title: "Contacts", toolName: "show_contacts", args: { text: "gavinski" },
      result: { structuredContent: { text: "gavinski" } },
    });
  });

  it("says what is wrong with the arguments instead of opening the app", async () => {
    panel();
    fireEvent.change(screen.getByLabelText(/Arguments \(JSON\)/), { target: { value: "[1]" } });
    await userEvent.click(screen.getByRole("button", { name: "Open the app" }));
    expect(screen.getByText(/must be a JSON object/)).toBeInTheDocument();
    expect(fake.previews).toHaveLength(0);
  });

  it("needs the app published and turned on", () => {
    panel({ published: null });
    expect(screen.getByText(/Publish the app to test it/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open the app" })).toBeDisabled();
  });

  it("says when the draft differs from what it shows", () => {
    panel({ changed: true });
    expect(screen.getByText("This shows the published app, not your draft.")).toBeInTheDocument();
  });

  it("leads to the Test of each tool that opens the app", async () => {
    const { onTestTool } = panel();
    await userEvent.click(screen.getByRole("button", { name: "Test it" }));
    expect(onTestTool).toHaveBeenCalledWith("show_contacts");
  });
});

describe("test arguments for an app", () => {
  it("are a JSON object, empty when nothing is typed", () => {
    expect(parseArgs("")).toEqual({ args: {} });
    expect(parseArgs('{"a": 1}')).toEqual({ args: { a: 1 } });
    expect(parseArgs("{")).toHaveProperty("error");
    expect(startingArgs([])).toEqual({});
  });
});
