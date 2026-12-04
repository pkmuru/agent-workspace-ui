import type { Cell, Row } from "@/features/rich-content/blockSchema";

export type ColumnType = "text" | "number" | "date";

const NUMBER_TEXT = /^[+-]?(\d[\d,]*(\.\d+)?|\.\d+)(e[+-]?\d+)?$/i;

/**
 * A cell as a number, or null. Reads what people write in tables: "1,234.5", "12%",
 * "$ 40", "(3.2)" for a negative.
 */
export function numberOf(value: Cell | undefined): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  let text = value.trim();
  const negative = /^\(.*\)$/.test(text);
  if (negative) text = text.slice(1, -1);
  text = text.replace(/^[$€£¥]\s*/, "").replace(/\s*%$/, "").trim();
  if (!NUMBER_TEXT.test(text)) return null;
  const number = Number(text.replace(/,/g, ""));
  if (!Number.isFinite(number)) return null;
  return negative ? -number : number;
}

const isEmpty = (value: Cell | undefined) => value === null || value === undefined || value === "";

/** "number" when every filled cell of the column is one; otherwise "text". */
export function columnType(rows: readonly Row[], key: string): ColumnType {
  let filled = 0;
  for (const row of rows) {
    const value = row[key];
    if (isEmpty(value)) continue;
    if (numberOf(value) === null) return "text";
    filled++;
  }
  return filled > 0 ? "number" : "text";
}

function sortValue(value: Cell | undefined, type: ColumnType): number | string | null {
  if (isEmpty(value)) return null;
  if (type === "number") return numberOf(value);
  if (type === "date") {
    const time = Date.parse(String(value));
    return Number.isNaN(time) ? null : time;
  }
  return String(value);
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** The rows in the order of one column. Empty cells stay last in both directions; equal rows keep their order. */
export function sortRows<T extends Row>(rows: readonly T[], key: string, type: ColumnType, direction: "asc" | "desc"): T[] {
  const sign = direction === "asc" ? 1 : -1;
  return rows
    .map((row, index) => ({ row, index, value: sortValue(row[key], type) }))
    .sort((a, b) => {
      if (a.value === null || b.value === null) return a.value === b.value ? a.index - b.index : a.value === null ? 1 : -1;
      const order =
        typeof a.value === "number" && typeof b.value === "number" ? a.value - b.value : collator.compare(String(a.value), String(b.value));
      return order === 0 ? a.index - b.index : order * sign;
    })
    .map((entry) => entry.row);
}
