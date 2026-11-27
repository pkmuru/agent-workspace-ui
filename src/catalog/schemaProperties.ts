/*
 * A tool's input_schema as an editable list of properties, and back.
 *
 * The list shows what most tools need (name, type, description, required, examples, enum,
 * pattern, default). Everything else is kept as it is: keywords of a property the list does not show
 * (minimum, items, format, ...) stay in its `extra`, and keywords of the schema itself
 * (additionalProperties, $defs, ...) in `rest`. So toSchema(fromSchema(s)) is s.
 */

export const PROPERTY_TYPES = ["string", "number", "integer", "boolean", "array", "object"] as const;
export type PropertyType = (typeof PROPERTY_TYPES)[number];

export interface PropertyRow {
  /** Stable id for React lists; not part of the schema. */
  id: string;
  name: string;
  /** null: the property has no single simple type (e.g. ["string", "null"]); see extra.type. */
  type: PropertyType | null;
  description: string;
  required: boolean;
  /** null: no enum. */
  enum: unknown[] | null;
  pattern: string;
  /** undefined: no default. */
  default?: unknown;
  /** Sample values (the JSON Schema keyword `examples`); null: none. */
  examples: unknown[] | null;
  /** Keywords the list does not show. */
  extra: Record<string, unknown>;
  /** The property's keywords in their original order, so they come back where they were. */
  keys: string[];
}

export interface SchemaModel {
  rows: PropertyRow[];
  /** The schema as loaded: its other keywords ("type" included) are kept, in order; properties and required are replaced. */
  rest: Record<string, unknown>;
  /** The schema had a "required" list (possibly empty): keep it even when nothing is required. */
  hadRequired: boolean;
}

const SHOWN = ["type", "description", "enum", "pattern", "default", "examples"] as const;
let nextId = 0;
export const newRowId = () => `p${++nextId}`;

/** A new, empty row. */
export function emptyRow(name = ""): PropertyRow {
  return { id: newRowId(), name, type: "string", description: "", required: false, enum: null, pattern: "", examples: null, extra: {}, keys: [] };
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

/** Whether the list can show this schema at all (properties must be an object). */
export function listable(schema: unknown): boolean {
  return isObject(schema) && (schema.properties === undefined || isObject(schema.properties)) &&
    (schema.required === undefined || (Array.isArray(schema.required) && schema.required.every((r) => typeof r === "string")));
}

function rowFrom(name: string, prop: unknown, required: boolean): PropertyRow {
  const source = isObject(prop) ? prop : {};
  const row: PropertyRow = { id: newRowId(), name, type: null, description: "", required, enum: null, pattern: "", examples: null, extra: {}, keys: Object.keys(source) };
  // A property that is not an object (e.g. `true`) is kept whole.
  if (!isObject(prop)) row.extra = { $value: prop };
  for (const [key, value] of Object.entries(source)) {
    if (key === "type" && typeof value === "string" && (PROPERTY_TYPES as readonly string[]).includes(value)) row.type = value as PropertyType;
    else if (key === "description" && typeof value === "string") row.description = value;
    else if (key === "enum" && Array.isArray(value)) row.enum = value;
    else if (key === "pattern" && typeof value === "string") row.pattern = value;
    else if (key === "default") row.default = value;
    else if (key === "examples" && Array.isArray(value)) row.examples = value;
    else row.extra[key] = value;
  }
  return row;
}

export function fromSchema(schema: Record<string, unknown>): SchemaModel {
  const properties = isObject(schema.properties) ? schema.properties : {};
  const required = new Set(Array.isArray(schema.required) ? schema.required.filter((r): r is string => typeof r === "string") : []);
  return {
    rows: Object.entries(properties).map(([name, prop]) => rowFrom(name, prop, required.has(name))),
    rest: schema,
    hadRequired: Array.isArray(schema.required),
  };
}

function propertyOf(row: PropertyRow): unknown {
  if ("$value" in row.extra && row.type === null && !row.description && row.enum === null && !row.pattern && row.default === undefined && row.examples === null) {
    return row.extra.$value;
  }
  const shown: Record<string, unknown> = {};
  if (row.type !== null) shown.type = row.type;
  if (row.description) shown.description = row.description;
  if (row.enum !== null) shown.enum = row.enum;
  if (row.pattern) shown.pattern = row.pattern;
  if (row.default !== undefined) shown.default = row.default;
  if (row.examples !== null) shown.examples = row.examples;
  const extra = Object.fromEntries(Object.entries(row.extra).filter(([key]) => key !== "$value" && !(key === "type" && row.type !== null)));
  // Keywords that were there keep their place; new ones follow in the usual order.
  const out: Record<string, unknown> = {};
  for (const key of row.keys) {
    if (key in shown) out[key] = shown[key];
    else if (key in extra) out[key] = extra[key];
  }
  for (const key of SHOWN) if (key in shown && !(key in out)) out[key] = shown[key];
  for (const [key, value] of Object.entries(extra)) if (!(key in out)) out[key] = value;
  return out;
}

/** The schema for these rows; keywords the list does not show are kept from `model.rest`. */
export function toSchema(model: SchemaModel, rows: PropertyRow[] = model.rows): Record<string, unknown> {
  const properties: Record<string, unknown> = {};
  for (const row of rows) if (row.name) properties[row.name] = propertyOf(row);
  const required = rows.filter((row) => row.required && row.name).map((row) => row.name);

  const out: Record<string, unknown> = {};
  const rest = model.rest;
  if (!("type" in rest)) out.type = "object";
  const placed = { properties: false, required: false };
  for (const [key, value] of Object.entries(rest)) {
    if (key === "properties") {
      out.properties = properties;
      placed.properties = true;
    } else if (key === "required") {
      if (required.length > 0 || model.hadRequired) out.required = required;
      placed.required = true;
    } else out[key] = value;
  }
  if (!placed.properties) out.properties = properties;
  if (!placed.required && required.length > 0) out.required = required;
  return out;
}

/** Equal as JSON, ignoring key order. */
export function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (isObject(value)) return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
  return value;
}

/** A row's default or enum value as the user types it: plain text for strings, JSON otherwise. */
export function valueToText(value: unknown, type: PropertyType | null): string {
  if (value === undefined) return "";
  if (type === "string" && typeof value === "string") return value;
  return JSON.stringify(value);
}

/** The value for typed text; strings stay text, other types must be JSON. Throws on invalid JSON. */
export function textToValue(text: string, type: PropertyType | null): unknown {
  if (type === "string") return text;
  if (type === "number" || type === "integer") {
    const n = Number(text);
    if (text.trim() === "" || Number.isNaN(n)) throw new Error("must be a number");
    if (type === "integer" && !Number.isInteger(n)) throw new Error("must be a whole number");
    return n;
  }
  if (type === "boolean") {
    if (text === "true") return true;
    if (text === "false") return false;
    throw new Error("must be true or false");
  }
  return JSON.parse(text);
}

/** One of a row's examples as the user types it: plain text for strings, JSON otherwise. */
export function exampleToText(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value);
}

/** The example for typed text: a value of the row's type when the text is one, else the text itself. */
export function textToExample(text: string, type: PropertyType | null): unknown {
  if (type === "string") return text;
  try {
    return textToValue(text, type);
  } catch {
    return text;
  }
}
