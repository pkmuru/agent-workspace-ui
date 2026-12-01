import { describe, expect, it } from "vitest";
import { loadTokenCounter } from "./tokenCount";

// The expected numbers are from Python's tiktoken 0.14:
// len(tiktoken.get_encoding("o200k_base").encode(text, disallowed_special=()))
describe("loadTokenCounter", () => {
  it("counts as tiktoken does with o200k_base", async () => {
    const count = await loadTokenCounter();
    expect(count("")).toBe(0);
    expect(count("contacts_search")).toBe(2);
    expect(count('{"client_id": "C-00123456"}')).toBe(11);
    expect(count("Kundenberatungsgespräch für Vermögensverwaltung")).toBe(10);
  }, 20_000);

  it("counts a special token as text instead of refusing it", async () => {
    const count = await loadTokenCounter();
    expect(count("stop at <|endoftext|> please")).toBe(10);
  }, 20_000);
});
