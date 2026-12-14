import { describe, expect, it } from "vitest";
import { ChartBlockSchema } from "@/features/rich-content/blockSchema";
import { chartOfMermaid } from "./mermaidChart";

describe("chartOfMermaid", () => {
  it("reads a mermaid pie as a pie chart", () => {
    const chart = chartOfMermaid(`pie showData title Asset allocation
    "Equity — $57.7M" : 57.7
    "Fixed Income" : 17.1
    "Cash" : 5.92`);
    expect(chart).toEqual({
      type: "chart",
      kind: "pie",
      title: "Asset allocation",
      data: [{ name: "Equity — $57.7M", value: 57.7 }, { name: "Fixed Income", value: 17.1 }, { name: "Cash", value: 5.92 }],
      x: "name",
      series: [{ key: "value", label: "Value" }],
    });
    expect(ChartBlockSchema.safeParse(chart).success).toBe(true);
  });

  it("takes the title of a pie from its own line or from the front matter, and skips comments", () => {
    expect(chartOfMermaid('pie\n  title Shares\n  %% a comment\n  "A" : 1\n  "B" : 2')?.title).toBe("Shares");
    expect(chartOfMermaid('---\ntitle: From the top\n---\npie\n  "A" : 1')?.title).toBe("From the top");
  });

  it("reads the bars of an xychart, named by its y axis", () => {
    const chart = chartOfMermaid(`xychart-beta
    title "Asset Class Allocation — % of Book"
    x-axis ["Equity", "Fixed Income", Other]
    y-axis "% of Book" 0 --> 60
    bar [59.01, 17.51, 15.98]`);
    expect(chart).toEqual({
      type: "chart",
      kind: "bar",
      title: "Asset Class Allocation — % of Book",
      data: [{ category: "Equity", s1: 59.01 }, { category: "Fixed Income", s1: 17.51 }, { category: "Other", s1: 15.98 }],
      x: "category",
      series: [{ key: "s1", label: "% of Book" }],
    });
    expect(ChartBlockSchema.safeParse(chart).success).toBe(true);
  });

  it("reads several lines as several series and counts the points of an axis without names", () => {
    const chart = chartOfMermaid("xychart-beta\n  x-axis Month 1 --> 3\n  line [1, 2, 3]\n  line [4, 5]");
    expect(chart?.kind).toBe("line");
    expect(chart?.series).toEqual([{ key: "s1", label: "Series 1" }, { key: "s2", label: "Series 2" }]);
    expect(chart?.data).toEqual([{ category: "1", s1: 1, s2: 4 }, { category: "2", s1: 2, s2: 5 }, { category: "3", s1: 3, s2: null }]);
  });

  it("leaves to mermaid what is no chart, bars with a line over them, and source it does not know", () => {
    expect(chartOfMermaid("flowchart LR\n  A --> B")).toBeNull();
    expect(chartOfMermaid("xychart-beta\n  x-axis [a, b]\n  bar [1, 2]\n  line [1, 2]")).toBeNull();
    expect(chartOfMermaid('pie\n  "A" : 1\n  something else')).toBeNull();
    expect(chartOfMermaid("pie title Empty")).toBeNull();
    expect(chartOfMermaid("")).toBeNull();
  });
});
