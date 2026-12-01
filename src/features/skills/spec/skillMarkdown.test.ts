import { describe, expect, it } from "vitest";
import { catalogueLine, estimateTokens, skillMarkdown } from "./skillMarkdown";

describe("skillMarkdown", () => {
  it("puts name and description in the front matter, then the instructions", () => {
    expect(skillMarkdown({ name: "contacts", description: "Find: people", instructions: "# Contacts\n\nStep 1." }))
      .toBe('---\nname: contacts\ndescription: "Find: people"\n---\n\n# Contacts\n\nStep 1.');
    expect(skillMarkdown({ name: "x", description: 'say "hi"\nthen go', instructions: "" }))
      .toBe('---\nname: x\ndescription: "say \\"hi\\"\\nthen go"\n---\n\n');
  });

  it("gives the catalogue line and a token estimate", () => {
    expect(catalogueLine({ name: "contacts", description: "Find people." })).toBe("contacts: Find people.");
    expect(estimateTokens("12345678")).toBe(2);
    expect(estimateTokens("123456789")).toBe(3);
  });
});
