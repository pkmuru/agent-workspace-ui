import { describe, expect, it } from "vitest";
import type { ChartBlock } from "@/features/rich-content/blockSchema";
import { MAX_SERIES, pointsOf, seriesOf, slicesOf } from "./chartData";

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
