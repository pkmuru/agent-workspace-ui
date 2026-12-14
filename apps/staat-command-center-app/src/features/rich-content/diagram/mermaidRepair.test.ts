import { describe, expect, it } from "vitest";
import { keepComparisons, repairFlowchart } from "./mermaidRepair";

const repaired = (body: string) => repairFlowchart(`flowchart TD\n${body}`)?.split("\n").slice(1).join("\n");

describe("repairFlowchart", () => {
  it("quotes a label that holds brackets, a pipe or a leading slash", () => {
    expect(repaired("  A[Start (init)] --> B{Valid (yes/no)?}")).toBe('  A["Start (init)"] --> B{"Valid (yes/no)?"}');
    expect(repaired("  A[Config {json}] --> B[Array[0] item]")).toBe('  A["Config {json}"] --> B["Array[0] item"]');
    expect(repaired("  A[Choose a | b] --> B[/api/users]")).toBe('  A["Choose a | b"] --> B["/api/users"]');
  });

  it("writes a quote inside a label as an apostrophe", () => {
    expect(repaired('  A["He said "hi""] --> B[Use "quotes" here]')).toBe("  A[\"He said 'hi'\"] --> B[\"Use 'quotes' here\"]");
  });

  it("repairs the label of a real answer: brackets between line breaks", () => {
    expect(repaired("  G --> H[Dec 2–3<br/>RCAD462N abended (U010):<br/>MIR3 generated]\n  H --> I{A file<br/>every day?}")).toBe(
      '  G --> H["Dec 2–3<br/>RCAD462N abended (U010):<br/>MIR3 generated"]\n  H --> I{A file<br/>every day?}',
    );
  });

  it("leaves an edge between two nodes alone", () => {
    expect(repaired("  A --- B[Label (x)] --- C")).toBe('  A --- B["Label (x)"] --- C');
  });

  it("quotes the text of an edge that holds brackets", () => {
    expect(repaired("  A -->|Yes (auto)| B\n  A -- No (manual) --> C")).toBe('  A -->|"Yes (auto)"| B\n  A -- "No (manual)" --> C');
  });

  it("keeps the shapes written with two pairs of brackets", () => {
    expect(repaired("  A([Start (now)]) --> B[(Data (db))]\n  B --> C((Stop (x)))")).toBe('  A(["Start (now)"]) --> B[("Data (db)")]\n  B --> C(("Stop (x)"))');
  });

  it("renames a node called end, but not the end of a subgraph", () => {
    expect(repaired("  subgraph Data Layer (DB)\n    start --> end\n  end")).toBe('subgraph sub1["Data Layer (DB)"]\n    start --> End\n  end');
  });

  it("writes typed arrows as mermaid's and drops a comment after a statement", () => {
    expect(repaired("  A[Start] → B[End] %% the end")).toBe("  A[Start] --> B[End]");
  });

  it("adds the first line to a flowchart that has none", () => {
    expect(repairFlowchart("A[Start] --> B[End]")).toBe("flowchart TD\nA[Start] --> B[End]");
  });

  it("is null when there is nothing to rewrite, and for other diagrams", () => {
    expect(repairFlowchart("flowchart LR\n  A([Start]) --> B[(Database)]\n  B --> C{{Hex}}\n  C -->|yes| D[/Input/]\n  classDef x fill:#f96\n  style A fill:#fff")).toBeNull();
    expect(repairFlowchart("sequenceDiagram\n  A->>B: Hello (again)")).toBeNull();
    expect(repairFlowchart("pie\n  \"A (x)\" : 1")).toBeNull();
  });
});

describe("keepComparisons", () => {
  it("writes the > of a label as #gt; and keeps tags, arrows and shapes", () => {
    expect(keepComparisons('flowchart TD\n  A[Score > 70<br/>and x >= 2] -->|a > b| B>Flag]\n  B --> C["c > d"]')).toBe(
      'flowchart TD\n  A[Score #gt; 70<br/>and x #gt;= 2] -->|a #gt; b| B>Flag]\n  B --> C["c #gt; d"]',
    );
  });

  it("is null when no label has one, and changes nothing else", () => {
    expect(keepComparisons("flowchart TD\n  start --> B[One<br/>two] %% note\n  B --> C")).toBeNull();
    expect(keepComparisons("sequenceDiagram\n  A->>B: x > y")).toBeNull();
    expect(keepComparisons("A[x > y] --> B")).toBeNull();
  });
});
