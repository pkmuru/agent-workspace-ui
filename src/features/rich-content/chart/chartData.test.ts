import { describe, expect, it } from "vitest";
import type { ChartBlock } from "@/features/rich-content/blockSchema";
import { MAX_SERIES, formatShare, peakOf, pointsOf, seriesOf, slicesOf, tickFormatOf } from "./chartData";

describe("seriesOf", () => {
  it("labels a series with its key when it has no label, and draws at most eight", () => {
    const block: ChartBlock = {
      type: "chart",
      kind: "line",
      data: [],
      x: "month",
      series: [{ key: "pnl", label: "P&L" }, ...Array.from({ length: 9 }, (_, i) => ({ key: `s${i}` }))],
    };
    const { series, dropped } = seriesOf(block);
    expect(series).toHaveLength(MAX_SERIES);
    expect(series.slice(0, 2)).toEqual([{ key: "pnl", label: "P&L" }, { key: "s0", label: "s0" }]);
    expect(dropped).toBe(2);
  });
});

describe("pointsOf", () => {
  it("makes the category text and the values numbers", () => {
    const data = [{ month: 1, pnl: "1,200", cost: 3 }, { month: "Feb", pnl: "n/a", cost: null }];
    expect(pointsOf(data, "month", [{ key: "pnl", label: "P&L" }, { key: "cost", label: "Cost" }])).toEqual([
      { month: "1", pnl: 1200, cost: 3 },
      { month: "Feb", pnl: null, cost: null },
    ]);
  });
});

describe("peakOf", () => {
  const series = [{ key: "a", label: "a" }, { key: "b", label: "b" }];
  const points = [{ x: "1", a: 40, b: 70 }, { x: "2", a: -90, b: null }, { x: "3", a: -30, b: 20 }];

  it("is the value farthest from zero", () => {
    expect(peakOf(points, series, false)).toBe(90);
  });

  it("adds up a stack on each side of zero", () => {
    expect(peakOf(points, series, true)).toBe(110);
  });
});

describe("tickFormatOf", () => {
  it("writes ticks in full on an axis below 10,000 and short on one that reaches it", () => {
    expect(tickFormatOf(9_999)(2500)).toBe((2500).toLocaleString());
    expect(tickFormatOf(10_000)(2500)).toMatch(/^2[.,]5\s?K$/i);
    expect(tickFormatOf(4_000_000)(1_500_000)).toMatch(/^1[.,]5\s?M$/i);
  });
});

describe("formatShare", () => {
  it("rounds a large share and keeps a decimal for a small one", () => {
    expect(formatShare(59.01, 100)).toBe("59%");
    expect(formatShare(6.06, 100)).toBe("6.1%");
    expect(formatShare(0.79, 100)).toBe("0.8%");
    expect(formatShare(0.012, 100)).toBe("<0.1%");
    expect(formatShare(0, 100)).toBe("0%");
    expect(formatShare(5, 0)).toBe("0%");
  });
});

describe("slicesOf", () => {
  it("makes one slice per row with a value above zero", () => {
    const data = [{ desk: "FX", share: 40 }, { desk: "Rates", share: "25%" }, { desk: "Credit", share: 0 }, { desk: "Loss", share: -5 }];
    expect(slicesOf(data, "desk", "share")).toEqual([{ name: "FX", value: 40 }, { name: "Rates", value: 25 }]);
  });

  it("adds up the smallest slices as Other beyond eight", () => {
    const data = Array.from({ length: 10 }, (_, i) => ({ desk: `D${i}`, share: i + 1 }));
    const slices = slicesOf(data, "desk", "share");
    expect(slices).toHaveLength(MAX_SERIES);
    expect(slices.map((s) => s.name)).toEqual(["D3", "D4", "D5", "D6", "D7", "D8", "D9", "Other"]);
    expect(slices.at(-1)).toEqual({ name: "Other", value: 1 + 2 + 3 });
  });
});
