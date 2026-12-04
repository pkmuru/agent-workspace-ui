import { describe, expect, it } from "vitest";
import { MAX_FOLLOW_UPS, followUpLines } from "./followUpLines";

describe("followUpLines", () => {
  it("reads one follow-up per line", () => {
    expect(followUpLines("Show it by region\nDraw it as a chart\n")).toEqual(["Show it by region", "Draw it as a chart"]);
  });

  it("reads a list and quoted lines too", () => {
    expect(followUpLines('- Show it by region\n2. "Draw it as a chart"\n* ‘Email it to Anna’')).toEqual([
      "Show it by region",
      "Draw it as a chart",
      "Email it to Anna",
    ]);
  });

  it("leaves out empty lines, repeats and lines too long for a button, and stops at four", () => {
    const long = "x".repeat(121);
    expect(followUpLines(`\nA\n\nA\n${long}\nB`)).toEqual(["A", "B"]);
    expect(followUpLines("1\n2\n3\n4\n5\n6")).toHaveLength(MAX_FOLLOW_UPS);
  });

  it("keeps a hyphen or a number that is part of the text", () => {
    expect(followUpLines("Year-to-date figures\n2026 compared with 2025")).toEqual(["Year-to-date figures", "2026 compared with 2025"]);
  });
});
