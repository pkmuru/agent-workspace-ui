import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import type { CatalogEntry } from "@/features/catalog/spec/catalogSchema";
import { fieldDomId } from "@/features/catalog/spec/fields";
import { ArgumentsSection, BasicsSection, CallSection, ResponseSection } from "./ToolForm";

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
  updatedBy: "u", updatedByName: "", updatedAt: "2026-12-01T10:00:00Z", publishedBy: null, publishedByName: null, publishedAt: null, agentDescription: null,
});

const OPTIONS = {
  actionTypes: ["READ", "PREPARE", "ACT"],
  sensitivityLevels: ["Public", "Internal", "Confidential"],
  descriptionLimit: 1024,
  contextVariables: [
    { name: "user_gpn", description: "The signed-in user's GPN" },
    { name: "user_email", description: "The signed-in user's email address" },
  ],
};

/** Basics on a spec it edits; `spec` holds the latest. */
function BasicsHarness({ onSpec, start = {} }: { onSpec: (spec: Record<string, unknown>) => void; start?: Record<string, unknown> }) {
  const [spec, setSpec] = useState<Record<string, unknown>>({ group: "orders", name: "get", description: "Get one order.", backend: "", ...start });
  const tools = [catalogTool("orders_get", "This tool.", true), catalogTool("insights_get", "Client insights.", true), catalogTool("tickets_get", "Tickets.", false)];
  return (
    <MantineProvider env="test">
      <BasicsSection spec={spec} errorOf={() => undefined} setJsonError={() => {}} canEdit isNew={false} backends={[]} tools={tools} options={OPTIONS} onOpenBackend={() => {}}
        set={(key, value) => setSpec((prev) => {
          const next = { ...prev, [key]: value };
          onSpec(next);
          return next;
        })} />
    </MantineProvider>
  );
}

/** Puts text into a field at once (typing it key by key renders the form for every character). */
async function fill(label: string, text: string) {
  await userEvent.click(screen.getByLabelText(label));
  await userEvent.paste(text);
}

describe("Basics: the sections of the description", () => {
  it("come after Description in the order the agent reads them, and edit their fields", async () => {
    let spec: Record<string, unknown> = {};
    render(<BasicsHarness onSpec={(s) => (spec = s)} />);
    const boxes = screen.getAllByRole("textbox");
    const first = boxes.indexOf(screen.getByLabelText("Description")) + 1;
    const labels = ["Use when", "Not for", "Prerequisites", "Returns"];
    // The two with a tool picker have its search box between them and the next section.
    expect(boxes.slice(first).filter((box) => box.tagName === "TEXTAREA")).toEqual(labels.map((label) => screen.getByLabelText(label)));

    await fill("Use when", "The user names an order.");
    await fill("Not for", "Changing an order.");
    await fill("Prerequisites", "An order id.");
    await fill("Returns", "The order.");
    expect(spec).toMatchObject({ use_when: "The user names an order.", not_for: "Changing an order.", prerequisites: "An order id.", output: "The order." });
  });

  it("count a section only as its limit comes near", () => {
    render(<BasicsHarness onSpec={() => {}} start={{ not_for: "x".repeat(700), output: "short" }} />);
    expect(screen.getByText("700 / 1,000")).toBeInTheDocument();
    expect(screen.queryByText("5 / 1,000")).not.toBeInTheDocument();
  });

  it("insert another tool's name at the cursor, published tools first", async () => {
    let spec: Record<string, unknown> = {};
    render(<BasicsHarness onSpec={(s) => (spec = s)} />);
    await fill("Not for", "Looking up clients: use ");
    await userEvent.click(screen.getAllByPlaceholderText("Insert a tool name…")[0]);
    const options = screen.getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual(["insights_getClient insights.", "tickets_getTickets."]); // not this tool
    await userEvent.click(screen.getByRole("option", { name: /insights_get/ }));
    expect(spec.not_for).toBe("Looking up clients: use insights_get");
    // Prerequisites sends the agent to other tools too; Use when and Returns have no picker.
    expect(screen.getAllByPlaceholderText("Insert a tool name…")).toHaveLength(2);
  });
});

/** A field's input, by the id problems jump to (a Mantine Select labels its input and its list alike). */
const field = (name: string) => document.getElementById(fieldDomId(name))!;

describe("Response: the app that shows the result", () => {
  const app = (name: string, title: string, published: boolean): CatalogEntry => ({
    ...catalogTool(name, "", published),
    draft: { name, title, html_url: `https://apps.example.com/${name}/index.html` },
    published: published ? { name, title, html_url: `https://apps.example.com/${name}/index.html` } : null,
  });

  function ResponseHarness({ onSpec, start = {} }: { onSpec: (spec: Record<string, unknown>) => void; start?: Record<string, unknown> }) {
    const [spec, setSpec] = useState<Record<string, unknown>>({ group: "hello", name: "greet", backend: "demo", ...start });
    return (
      <MantineProvider env="test">
        <ResponseSection spec={spec} errorOf={() => undefined} setJsonError={() => {}} canEdit isNew={false} onTrySelect={() => {}}
          apps={[app("hello", "Hello", true), app("orders", "Orders", false)]} onOpenApp={() => {}}
          set={(key, value) => setSpec((prev) => {
            const next = { ...prev, [key]: value };
            onSpec(next);
            return next;
          })} />
      </MantineProvider>
    );
  }

  it("offers the App catalog's apps and sets the tool's app", async () => {
    let spec: Record<string, unknown> = {};
    render(<ResponseHarness onSpec={(s) => (spec = s)} />);
    await userEvent.click(field("app"));
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["hello: Hello", "orders: Orders (not published)"]);
    await userEvent.click(screen.getByRole("option", { name: "hello: Hello" }));
    expect(spec.app).toBe("hello");
    expect(screen.getByText("https://apps.example.com/hello/index.html")).toBeInTheDocument();
  });

  it("leaves the field out of the spec when the app is cleared", async () => {
    let spec: Record<string, unknown> = {};
    render(<ResponseHarness onSpec={(s) => (spec = s)} start={{ app: "hello" }} />);
    expect(field("app")).toHaveValue("hello: Hello");
    await userEvent.click(field("app").parentElement!.querySelector("button")!);
    expect(spec.app).toBeUndefined();
    expect(JSON.stringify(spec)).not.toContain("app");
  });

  it("keeps showing an app the catalog no longer has", () => {
    render(<ResponseHarness onSpec={() => {}} start={{ app: "gone" }} />);
    expect(field("app")).toHaveValue("gone (not in the App catalog)");
  });

  it("needs the app, and has no select or error rules, for a tool without a backend", () => {
    render(<ResponseHarness onSpec={() => {}} start={{ backend: undefined, app: "hello" }} />);
    expect(screen.getByText(/This tool has no backend, so it needs one/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Select (JMESPath)")).not.toBeInTheDocument();
    expect(screen.queryByText("Error messages for the agent")).not.toBeInTheDocument();
  });
});

describe("A tool without a backend", () => {
  it("is chosen as the backend None, which empties the call", async () => {
    let spec: Record<string, unknown> = {};
    render(<BasicsHarness onSpec={(s) => (spec = s)} start={{ backend: "orders", method: "POST", path: "/orders", query: { a: 1 }, select: "id", errors: [{ status: 404, message: "x" }] }} />);
    await userEvent.click(field("backend"));
    await userEvent.click(screen.getByRole("option", { name: "None: opens an app, calls nothing" }));
    expect(JSON.parse(JSON.stringify(spec))).toEqual({
      group: "orders", name: "get", description: "Get one order.", mode: "rest", sse: null, query: null, body: null, headers: null, select: null, errors: [],
    });
    expect(screen.getByText(/This tool calls nothing/)).toBeInTheDocument();
  });

  it("has no call to edit", () => {
    render(
      <MantineProvider>
        <CallSection spec={{ group: "show", name: "contacts", app: "contacts" }} errorOf={() => undefined} setJsonError={() => {}} canEdit isNew={false} options={OPTIONS} set={() => {}} />
      </MantineProvider>,
    );
    expect(screen.getByText(/This tool has no backend, so it makes no call/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Path")).not.toBeInTheDocument();
  });
});

describe("Basics: classification", () => {
  it("sets the action type, and the Read-only hint that follows from it", async () => {
    let spec: Record<string, unknown> = {};
    render(<BasicsHarness onSpec={(s) => (spec = s)} start={{ annotations: { destructiveHint: true, openWorldHint: false } }} />);
    await userEvent.click(field("action_type"));
    await userEvent.click(screen.getByRole("option", { name: /^READ/ }));
    expect(spec.action_type).toBe("READ");
    expect(spec.annotations).toEqual({ readOnlyHint: true, openWorldHint: false }); // a tool that only reads destroys nothing
    expect(screen.getByRole("switch", { name: "Read-only" })).toBeDisabled();
    expect(screen.getByRole("switch", { name: "Read-only" })).toBeChecked();

    await userEvent.click(field("action_type"));
    await userEvent.click(screen.getByRole("option", { name: /^ACT/ }));
    expect(spec).toMatchObject({ action_type: "ACT", annotations: { readOnlyHint: false } });
  });

  it("offers the configured sensitivity levels, and keeps showing one that is no longer configured", async () => {
    let spec: Record<string, unknown> = {};
    render(<BasicsHarness onSpec={(s) => (spec = s)} start={{ sensitivity: "Secret" }} />);
    expect(field("sensitivity")).toHaveValue("Secret");
    await userEvent.click(field("sensitivity"));
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Public", "Internal", "Confidential", "Secret"]);
    await userEvent.click(screen.getByRole("option", { name: "Internal" }));
    expect(spec.sensitivity).toBe("Internal");
  });
});

describe("Call: context variables", () => {
  function CallHarness({ onSpec }: { onSpec: (spec: Record<string, unknown>) => void }) {
    const [spec, setSpec] = useState<Record<string, unknown>>({ backend: "orders", method: "POST", path: "/orders", input_schema: { type: "object", properties: {} } });
    return (
      <MantineProvider>
        <CallSection spec={spec} errorOf={() => undefined} setJsonError={() => {}} canEdit isNew={false} options={OPTIONS}
          set={(key, value) => setSpec((prev) => {
            const next = { ...prev, [key]: value };
            onSpec(next);
            return next;
          })} />
      </MantineProvider>
    );
  }

  it("inserts a context variable into the body, quoted outside a string, its description as a tooltip", async () => {
    let spec: Record<string, unknown> = {};
    render(<CallHarness onSpec={(s) => (spec = s)} />);
    const body = screen.getByLabelText("Body");
    await userEvent.click(body);
    await userEvent.paste('{"advisorGpn": }');
    (body as HTMLTextAreaElement).setSelectionRange(15, 15);
    // One "Insert context:" row each under Query, Body and Headers: the Body one is the second.
    const chips = screen.getAllByRole("button", { name: "user_gpn" });
    expect(chips).toHaveLength(3);
    expect(chips[1]).toHaveAttribute("title", "The signed-in user's GPN");
    await userEvent.click(chips[1]);
    expect(spec.body).toEqual({ advisorGpn: "${context.user_gpn}" });
  });
});
