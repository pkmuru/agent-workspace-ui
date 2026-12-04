import { describe, expect, it } from "vitest";
import { columnType, numberOf, sortRows } from "./sortRows";

describe("numberOf", () => {
  it("reads numbers as people write them in tables", () => {
    expect(numberOf(12.5)).toBe(12.5);
    expect(numberOf("1,234.5")).toBe(1234.5);
    expect(numberOf("12%")).toBe(12);
    expect(numberOf("$ 40")).toBe(40);
    expect(numberOf("(3.2)")).toBe(-3.2);
    expect(numberOf("-7")).toBe(-7);
  });

  it("is null for text, empty cells and dates", () => {
    expect(numberOf("FX")).toBeNull();
    expect(numberOf("")).toBeNull();
    expect(numberOf(null)).toBeNull();
    expect(numberOf("2026-12-03")).toBeNull();
  });
});

describe("columnType", () => {
  const rows = [{ a: "1,000", b: "x", c: null }, { a: "", b: "2", c: null }, { a: 5, b: "3", c: "" }];

  it("is number only when every filled cell is a number", () => {
    expect(columnType(rows, "a")).toBe("number");
    expect(columnType(rows, "b")).toBe("text");
    expect(columnType(rows, "c")).toBe("text");
  });
});

describe("sortRows", () => {
  const rows = [{ desk: "rates", pnl: "1,200" }, { desk: "FX", pnl: "-30" }, { desk: "Credit", pnl: "" }, { desk: "equity 10", pnl: "95" }, { desk: "equity 9", pnl: "95" }];
  const desks = (sorted: { desk: string }[]) => sorted.map((r) => r.desk);

  it("sorts numbers by value, with empty cells last in both directions", () => {
    expect(desks(sortRows(rows, "pnl", "number", "asc"))).toEqual(["FX", "equity 10", "equity 9", "rates", "Credit"]);
    expect(desks(sortRows(rows, "pnl", "number", "desc"))).toEqual(["rates", "equity 10", "equity 9", "FX", "Credit"]);
  });

  it("sorts text without regard to case, and digits in it by value", () => {
    expect(desks(sortRows(rows, "desk", "text", "asc"))).toEqual(["Credit", "equity 9", "equity 10", "FX", "rates"]);
  });

  it("sorts dates by time", () => {
    const dated = [{ day: "2026-12-03" }, { day: "2025-01-10" }, { day: "not a date" }];
    expect(sortRows(dated, "day", "date", "asc").map((r) => r.day)).toEqual(["2025-01-10", "2026-12-03", "not a date"]);
  });

  it("does not change the rows it was given", () => {
    const before = [...rows];
    sortRows(rows, "pnl", "number", "desc");
    expect(rows).toEqual(before);
  });
});
