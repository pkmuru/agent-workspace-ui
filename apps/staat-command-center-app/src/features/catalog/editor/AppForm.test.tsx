import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import type { CatalogEntry } from "@/features/catalog/spec/catalogSchema";
import { APP_STARTERS } from "@/features/catalog/spec/starters";
import { fieldDomId } from "@/features/catalog/spec/fields";
import { AppBasics } from "./AppForm";

/** The app form on a spec it edits, as the editor holds it; `onSpec` gets the latest. */
const catalogTool = (name: string, published: boolean): CatalogEntry => ({
  name, draft: { name }, published: published ? { name } : null, state: published ? "published" : "draft",
  updatedBy: "u", updatedByName: "", updatedAt: "2026-12-01T10:00:00Z", publishedBy: null, publishedByName: null, publishedAt: null, agentDescription: null,
});
const TOOLS = [catalogTool("contacts_search", true), catalogTool("insights_get", false)];

function Harness({ isNew = false, onSpec = () => {}, start = {} }: { isNew?: boolean; onSpec?: (spec: Record<string, unknown>) => void; start?: Record<string, unknown> }) {
  const [spec, setSpec] = useState<Record<string, unknown>>({ ...APP_STARTERS[0].build(""), ...start });
  return (
    <MantineProvider env="test">
      <AppBasics spec={spec} errorOf={() => undefined} setJsonError={() => {}} canEdit isNew={isNew} tools={TOOLS}
        set={(key, value) => setSpec((prev) => {
          const next = { ...prev, [key]: value };
          onSpec(next);
          return next;
        })} />
    </MantineProvider>
  );
}

describe("App form", () => {
  it("edits the title, description, page URL and Enabled", async () => {
    let spec: Record<string, unknown> = {};
    render(<Harness onSpec={(s) => (spec = s)} />);
    await userEvent.clear(screen.getByLabelText("Title"));
    await userEvent.type(screen.getByLabelText("Title"), "Greeting");
    await userEvent.click(screen.getByLabelText("Description (optional)"));
    await userEvent.paste(" Shows who was greeted.");
    await userEvent.clear(screen.getByLabelText("Page URL"));
    await userEvent.click(screen.getByLabelText("Page URL"));
    await userEvent.paste("https://apps.example.com/greeting/index.html");
    await userEvent.click(screen.getByRole("switch")); // Enabled: its description is part of its label
    expect(spec).toMatchObject({
      title: "Greeting",
      description: "Greets the user by name. Shows who was greeted.",
      html_url: "https://apps.example.com/greeting/index.html",
      enabled: false,
    });
  });

  it("shows the resource URI hosts get, and links the page while its URL is valid", async () => {
    render(<Harness isNew />);
    expect(screen.getByText("ui://staat/hello")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open page/ })).toHaveAttribute("href", "https://mcp-apps.example.com/hello/index.html");
    await userEvent.clear(screen.getByLabelText("Name"));
    await userEvent.type(screen.getByLabelText("Name"), "orders");
    expect(screen.getByText("ui://staat/orders")).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("Page URL"));
    expect(screen.queryByRole("link", { name: /Open page/ })).not.toBeInTheDocument();
  });

  it("keeps the name of a saved app", () => {
    render(<Harness />);
    expect(screen.getByLabelText("Name")).toHaveAttribute("readonly");
  });

  it("chooses the tools the page may call from the Tool catalog, and leaves none out of the spec", async () => {
    let spec: Record<string, unknown> = {};
    render(<Harness onSpec={(s) => (spec = s)} />);
    await userEvent.click(document.getElementById(fieldDomId("tools"))!);
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["contacts_search", "insights_get (not published)"]);
    await userEvent.click(screen.getByRole("option", { name: "contacts_search" }));
    expect(spec.tools).toEqual(["contacts_search"]);
    await userEvent.click(document.getElementById(fieldDomId("tools"))!.parentElement!.querySelector("button")!);
    expect(spec.tools).toBeUndefined();
  });

  it("keeps showing a listed tool the catalog no longer has", () => {
    render(<Harness start={{ tools: ["orders_gone"] }} />);
    expect(screen.getAllByText("orders_gone (not in the Tool catalog)").length).toBeGreaterThan(0);
  });
});
