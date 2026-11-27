import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { ArgumentsSection } from "./ToolForm";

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
