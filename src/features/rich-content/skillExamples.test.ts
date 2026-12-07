import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseChartFence } from "@/features/rich-content/chart/ChartFence";
import { documentInfo, isHtmlDocument } from "@/features/rich-content/document/htmlDocument";
import { followUpLines } from "@/features/rich-content/followups/followUpLines";
import { closedFence, splitMarkdownBlocks } from "@/ui/Markdown";

/*
 * The `rich-answers` skill (docs/skills/rich-answers) teaches the agents what this feature
 * draws. Its examples are read here as the chat reads an answer, so the skill cannot
 * drift from the schema unnoticed.
 */
const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../docs/skills/rich-answers");

const fences = ["SKILL.md", "references/chart-examples.md"].flatMap((file) =>
  splitMarkdownBlocks(fs.readFileSync(path.join(SKILL, file), "utf8")).flatMap((block) => closedFence(block) ?? []),
);

describe("the rich-answers skill", () => {
  it("shows only charts this feature can draw", () => {
    const charts = fences.filter((fence) => fence.lang === "chart");
    expect(charts).toHaveLength(4);
    for (const chart of charts) expect(parseChartFence(chart.body), chart.body).not.toBeNull();
  });

  it("shows a mermaid diagram under the language the chat looks for", () => {
    const diagrams = fences.filter((fence) => fence.lang === "mermaid");
    expect(diagrams).toHaveLength(1);
    expect(diagrams[0].body).toMatch(/^flowchart (LR|TD)\n/);
  });

  it("shows an HTML document the chat makes a card of", () => {
    const documents = fences.filter((fence) => fence.lang === "html");
    expect(documents).toHaveLength(1);
    expect(isHtmlDocument(documents[0].body)).toBe(true);
    expect(documentInfo(documents[0].body).title).toBe("CIO perspective: managing portfolio risk");
  });

  it("shows follow-ups the chat makes buttons of", () => {
    const followUps = fences.filter((fence) => fence.lang === "followups");
    expect(followUps).toHaveLength(1);
    expect(followUpLines(followUps[0].body)).toEqual(["Show the same by region", "Draw the trend as a line chart"]);
  });
});
