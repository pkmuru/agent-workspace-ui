import { describe, expect, it } from "vitest";
import { fileBaseName, toCsv, toTsv } from "./csv";

const columns = [
  { key: "desk", label: "Desk" },
  { key: "pnl", label: "P&L" },
];

describe("toCsv", () => {
  it("writes a header and rows with CRLF and a byte order mark", () => {
    expect(toCsv(columns, [{ desk: "FX", pnl: 1.5 }, { desk: "Rates", pnl: null }])).toBe("﻿Desk,P&L\r\nFX,1.5\r\nRates,\r\n");
  });

  it("quotes commas, quotes, line breaks and outer spaces", () => {
    const csv = toCsv(columns, [{ desk: 'A, "B"', pnl: "line 1\nline 2" }, { desk: " padded", pnl: true }]);
    expect(csv).toContain('"A, ""B""","line 1\nline 2"\r\n');
    expect(csv).toContain('" padded",true\r\n');
  });

  it("stops text from running as a formula, and leaves numbers alone", () => {
    const csv = toCsv(columns, [
      { desk: "=HYPERLINK(\"http://x\")", pnl: -2.5 },
      { desk: "@cmd", pnl: "-1,234.50" },
      { desk: "+SUM(A1)", pnl: "+3%" },
      { desk: "-", pnl: "-x" },
    ]);
    expect(csv).toContain("\"'=HYPERLINK(\"\"http://x\"\")\",-2.5\r\n");
    expect(csv).toContain("'@cmd,\"-1,234.50\"\r\n");
    expect(csv).toContain("'+SUM(A1),+3%\r\n");
    expect(csv).toContain("'-,'-x\r\n");
  });

  it("leaves a missing key empty", () => {
    expect(toCsv(columns, [{ desk: "FX" }])).toBe("﻿Desk,P&L\r\nFX,\r\n");
  });
});

describe("toTsv", () => {
  it("separates with tabs and keeps each row on one line", () => {
    expect(toTsv(columns, [{ desk: "a\tb", pnl: "x\ny" }, { desk: "=1+1", pnl: 2 }])).toBe("Desk\tP&L\na b\tx y\n'=1+1\t2");
  });
});

describe("fileBaseName", () => {
  it("makes a file name from the title, or uses the fallback", () => {
    expect(fileBaseName("FX P&L by desk", "table")).toBe("fx-p-l-by-desk");
    expect(fileBaseName("  ", "table")).toBe("table");
    expect(fileBaseName(undefined, "chart")).toBe("chart");
  });
});
