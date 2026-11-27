import { describe, expect, it } from "vitest";
import { emptyRow, fromSchema, listable, textToValue, toSchema, valueToText } from "./schemaProperties";

const roundTrip = (schema: Record<string, unknown>) => toSchema(fromSchema(schema));

describe("input_schema <-> property list", () => {
  it("round-trips a typical tool schema exactly, key order included", () => {
    const schema = {
      type: "object",
      properties: {
        order_id: { type: "string", description: "The order id, e.g. A-1001.", pattern: "^A-\\d+$" },
        include_lines: { type: "boolean", default: false },
        language: { type: "string", enum: ["en", "de"] },
      },
      required: ["order_id"],
    };
    const back = roundTrip(schema);
    expect(back).toEqual(schema);
    expect(JSON.stringify(back)).toBe(JSON.stringify(schema));
  });

  it("never drops keywords the list does not show", () => {
    const schema = {
      $schema: "https://json-schema.org/draft/2020-12/schema",
      type: "object",
      description: "Arguments",
      properties: {
        limit: { description: "How many", type: "integer", minimum: 1, maximum: 50, default: 10, examples: [5] },
        tags: { type: "array", items: { type: "string" }, uniqueItems: true },
        when: { type: ["string", "null"], format: "date" },
        anything: true,
        nested: { type: "object", properties: { a: { type: "number" } }, additionalProperties: false },
      },
      required: [],
      additionalProperties: false,
      $defs: { x: { type: "string" } },
    };
    const back = roundTrip(schema);
    expect(back).toEqual(schema);
    // Including the original key order inside a property (description before type).
    expect(Object.keys((back.properties as Record<string, object>).limit)).toEqual(Object.keys(schema.properties.limit));
  });

  it("shows what it understands as row fields", () => {
    const { rows } = fromSchema({
      type: "object",
      properties: { q: { type: "string", description: "Search text", enum: ["a"], pattern: "x", default: "a", minLength: 1 }, t: { type: ["string", "null"] } },
      required: ["q"],
    });
    expect(rows[0]).toMatchObject({ name: "q", type: "string", description: "Search text", required: true, enum: ["a"], pattern: "x", default: "a", extra: { minLength: 1 } });
    // Not a single simple type: kept as is, shown as "other".
    expect(rows[1]).toMatchObject({ name: "t", type: null, extra: { type: ["string", "null"] } });
  });

  it("writes edits back: rename, retype, required, add, remove", () => {
    const model = fromSchema({ type: "object", properties: { a: { type: "string", minLength: 2 }, b: { type: "integer" } } });
    const [a] = model.rows;
    const rows = [{ ...a, name: "query", required: true }, { ...emptyRow("limit"), type: "integer" as const, default: 10 }];
    expect(toSchema(model, rows)).toEqual({
      type: "object",
      properties: { query: { type: "string", minLength: 2 }, limit: { type: "integer", default: 10 } },
      required: ["query"],
    });
  });

  it("picking a type replaces an unusual one; clearing fields removes them", () => {
    const model = fromSchema({ type: "object", properties: { t: { type: ["string", "null"], description: "x", enum: [1] } } });
    const row = { ...model.rows[0], type: "string" as const, description: "", enum: null };
    expect(toSchema(model, [row])).toEqual({ type: "object", properties: { t: { type: "string" } } });
  });

  it("adds type object and properties to an empty schema, and skips rows without a name", () => {
    expect(toSchema(fromSchema({}), [emptyRow("")])).toEqual({ type: "object", properties: {} });
    expect(roundTrip({ type: "object", properties: {} })).toEqual({ type: "object", properties: {} });
  });

  it("knows when only the raw JSON tab can show a schema", () => {
    expect(listable({ type: "object", properties: {} })).toBe(true);
    expect(listable({ type: "object" })).toBe(true);
    expect(listable({ type: "object", properties: [] })).toBe(false);
    expect(listable({ type: "object", required: "a" })).toBe(false);
  });

  it("converts default and enum text per type", () => {
    expect(textToValue("10", "integer")).toBe(10);
    expect(() => textToValue("1.5", "integer")).toThrow("whole number");
    expect(textToValue("abc", "string")).toBe("abc");
    expect(textToValue("true", "boolean")).toBe(true);
    expect(textToValue('["a"]', "array")).toEqual(["a"]);
    expect(() => textToValue("{", "object")).toThrow();
    expect(valueToText("abc", "string")).toBe("abc");
    expect(valueToText(10, "integer")).toBe("10");
    expect(valueToText(undefined, "string")).toBe("");
  });
});
