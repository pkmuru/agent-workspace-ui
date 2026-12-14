import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { APP_STARTERS } from "@/features/catalog/spec/starters";
import { AppBasics } from "./AppForm";

/** The app form on a spec it edits, as the editor holds it; `onSpec` gets the latest. */
function Harness({ isNew = false, onSpec = () => {}, start = {} }: { isNew?: boolean; onSpec?: (spec: Record<string, unknown>) => void; start?: Record<string, unknown> }) {
  const [spec, setSpec] = useState<Record<string, unknown>>({ ...APP_STARTERS[0].build(""), ...start });
  return (
    <MantineProvider env="test">
      <AppBasics spec={spec} errorOf={() => undefined} setJsonError={() => {}} canEdit isNew={isNew}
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
});
