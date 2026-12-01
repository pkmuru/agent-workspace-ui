import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import type { CatalogEntry } from "@/features/catalog/spec/catalogSchema";
import { ArgumentsSection, BasicsSection } from "./ToolForm";

/** The Arguments section on a spec it edits, as the tool editor holds it. */
function Harness({ schema, onSchema }: { schema: Record<string, unknown>; onSchema: (schema: unknown) => void }) {
  const [spec, setSpec] = useState<Record<string, unknown>>({ input_schema: schema });
  return (
    <MantineProvider>
      <ArgumentsSection spec={spec} errorOf={() => undefined} setJsonError={() => {}} canEdit isNew={false}
        set={(key, value) => {
          setSpec((prev) => ({ ...prev, [key]: value }));
          onSchema(value);
        }} />
    </MantineProvider>
  );
}

describe("Arguments: examples", () => {
  it("shows an argument's examples and adds one typed in the list, commas included", async () => {
    let schema: unknown;
    render(<Harness schema={{ type: "object", properties: { message: { type: "string", examples: ["Hello"] }, limit: { type: "integer" } } }} onSchema={(s) => (schema = s)} />);
    expect(screen.getByText("Hello")).toBeInTheDocument();

    const [message, limit] = screen.getAllByLabelText("Examples");
    await userEvent.type(message, "Bye, for now{Enter}");
    await userEvent.type(limit, "10{Enter}");
    expect(schema).toEqual({
      type: "object",
      properties: { message: { type: "string", examples: ["Hello", "Bye, for now"] }, limit: { type: "integer", examples: [10] } },
    });
  });
});

const catalogTool = (name: string, description: string, published: boolean): CatalogEntry => ({
  name, draft: { description }, published: published ? { description } : null, state: published ? "published" : "draft",
  updatedBy: "u", updatedByName: "", updatedAt: "2026-12-01T10:00:00Z", publishedBy: null, publishedByName: null, publishedAt: null,
});

/** Basics on a spec it edits; `spec` holds the latest. */
function BasicsHarness({ onSpec }: { onSpec: (spec: Record<string, unknown>) => void }) {
  const [spec, setSpec] = useState<Record<string, unknown>>({ group: "orders", name: "get", description: "Get one order.", backend: "" });
  const tools = [catalogTool("orders_get", "This tool.", true), catalogTool("insights_get", "Client insights.", true), catalogTool("tickets_get", "Tickets.", false)];
  return (
    <MantineProvider env="test">
      <BasicsSection spec={spec} errorOf={() => undefined} setJsonError={() => {}} canEdit isNew={false} backends={[]} tools={tools} onOpenBackend={() => {}}
        set={(key, value) => setSpec((prev) => {
          const next = { ...prev, [key]: value };
          onSpec(next);
          return next;
        })} />
    </MantineProvider>
  );
}

describe("Basics: Not for", () => {
  it("comes right after Description, edits not_for and counts", async () => {
    let spec: Record<string, unknown> = {};
    render(<BasicsHarness onSpec={(s) => (spec = s)} />);
    const boxes = screen.getAllByRole("textbox");
    const notFor = screen.getByLabelText("Not for");
    expect(boxes[boxes.indexOf(screen.getByLabelText("Description")) + 1]).toBe(notFor);
    expect(screen.getByText("0 / 1,000")).toBeInTheDocument();

    await userEvent.type(notFor, "Changing an order.");
    expect(spec.not_for).toBe("Changing an order.");
    expect(screen.getByText("18 / 1,000")).toBeInTheDocument();
  });

  it("inserts another tool's name at the cursor, published tools first", async () => {
    let spec: Record<string, unknown> = {};
    render(<BasicsHarness onSpec={(s) => (spec = s)} />);
    await userEvent.type(screen.getByLabelText("Not for"), "Looking up clients: use ");
    await userEvent.click(screen.getByPlaceholderText("Insert a tool name…"));
    const options = screen.getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual(["insights_getClient insights.", "tickets_getTickets."]); // not this tool
    await userEvent.click(screen.getByRole("option", { name: /insights_get/ }));
    expect(spec.not_for).toBe("Looking up clients: use insights_get");
  });
});
