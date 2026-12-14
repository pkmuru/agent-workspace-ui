import type { Cell, Row } from "@/features/rich-content/blockSchema";

export interface ExportColumn {
  key: string;
  label: string;
}

/** Excel runs a cell that starts with one of these as a formula. */
const FORMULA_START = /^[=+\-@\t\r]/;
/** "-1,234.50", "+3%": starts like a formula but is only a number. */
const PLAIN_NUMBER = /^[+-]?(\d+([.,]\d+)*|\.\d+)(e[+-]?\d+)?%?$/i;

/**
 * A cell as text. Text that Excel would run as a formula gets a leading apostrophe
 * (a tool result or a model answer may carry text someone else wrote).
 */
function cellText(value: Cell | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value !== "string") return String(value);
  return FORMULA_START.test(value) && !PLAIN_NUMBER.test(value.trim()) ? `'${value}` : value;
}

const csvField = (text: string) => (/[",\r\n]|^\s|\s$/.test(text) ? `"${text.replace(/"/g, '""')}"` : text);

/** CSV as Excel reads it: RFC 4180 quoting, CRLF line ends and a UTF-8 byte order mark. */
export function toCsv(columns: readonly ExportColumn[], rows: readonly Row[]): string {
  const lines = [columns.map((c) => csvField(cellText(c.label))).join(",")];
  for (const row of rows) lines.push(columns.map((c) => csvField(cellText(row[c.key]))).join(","));
  return `﻿${lines.join("\r\n")}\r\n`;
}

const tsvField = (text: string) => text.replace(/[\t\r\n]+/g, " ");

/** Tab-separated text for the clipboard: pastes into Excel as cells. */
export function toTsv(columns: readonly ExportColumn[], rows: readonly Row[]): string {
  const lines = [columns.map((c) => tsvField(cellText(c.label))).join("\t")];
  for (const row of rows) lines.push(columns.map((c) => tsvField(cellText(row[c.key]))).join("\t"));
  return lines.join("\n");
}

/** A file name from a block's title: "FX P&L by desk" -> "fx-p-l-by-desk". */
export function fileBaseName(title: string | undefined, fallback: string): string {
  const slug = (title ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return slug || fallback;
}
