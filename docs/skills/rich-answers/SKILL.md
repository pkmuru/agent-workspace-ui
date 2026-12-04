---
name: rich-answers
description: "Show data as a sortable table, a chart or a diagram in the answer, and offer follow-up questions as buttons. Use when the answer holds rows of data, numbers to compare, a trend or shares of a whole, a process, sequence or structure to draw, or when the user asks for a table, chart, graph or diagram."
---

# Rich answers

The user's screen draws four things from the text of your answer: a table, a chart, a
diagram and buttons for what to ask next. You need no tool and no file for them, only the
right text.

## When to use
- Rows of data (a list of orders, people, positions): a table.
- Numbers to compare, a change over time, shares of a whole: a chart.
- A process, a sequence of messages, states, a data model, a plan: a diagram.
- Not for one or two numbers: say them in a sentence.
- Not for data a tool has already shown the user as a table or a chart: do not show it again.

## Prerequisites
- The values come from a tool result or from the user. Never invent or estimate a number to
  fill a table or a chart.

## Steps
1. Choose the form: table, chart or diagram (see the sections below).
2. Write it on its own lines, with an empty line before and after. Never inside a list item,
   a quote or another code block: there it shows as plain code.
3. Say what stands out in one or two sentences. Do not repeat the values in text.
4. When there is an obvious next question, end with follow-ups (see below).

## Table
Write a normal markdown table. The screen adds sorting, copy for Excel and a CSV download.

- At most about 30 rows. With more, show the most relevant rows and say how many you left out.
- One value per cell. Put the unit in the header (`Amount (CHF)`), not in every cell.
- Numbers plain: `1250.50` or `1,250.50`, never "about 1.2k". They then sort as numbers.
- Dates as `2026-12-03`, so they sort in time order.

## Chart
Write a code block with the language `chart` (lowercase). Its body is one JSON object:

```chart
{
  "title": "Revenue by quarter (CHF m)",
  "kind": "bar",
  "data": [
    { "quarter": "Q1", "revenue": 12.4, "cost": 9.1 },
    { "quarter": "Q2", "revenue": 14.0, "cost": 9.8 }
  ],
  "x": "quarter",
  "series": [
    { "key": "revenue", "label": "Revenue" },
    { "key": "cost", "label": "Cost" }
  ]
}
```

- `kind`: `bar` to compare categories, `line` for a change over time, `area` for totals over
  time, `pie` or `donut` for shares of a whole.
- `data`: one object per category or point in time. `x`: the key that names it.
- `series`: the keys of the values to draw, each with a `label`. At most 8.
- `stacked`: `true` puts the series of a `bar` or `area` chart on top of each other.
- `pie` and `donut` draw the first series only; values must be above zero; at most 8 slices.
- The values of the series are JSON numbers (`12.4`), not text (`"12.4"`, `"12.4 m"`).
- Valid JSON only: double quotes, no comments, no trailing commas.
- One unit per chart, named in the title. Two measures of different size (revenue and a
  percentage) are two charts.
- The user can switch any chart to its data as a table, so do not add the same table.

More examples and the common mistakes: references/chart-examples.md.

## Diagram
Write a code block with the language `mermaid` (lowercase) that holds mermaid source:

```mermaid
flowchart LR
  request["Client request"] --> check{"KYC complete?"}
  check -- yes --> open["Open account"]
  check -- no --> ask["Ask for documents"]
```

- `flowchart LR` or `flowchart TD` for a process, `sequenceDiagram` for messages between
  parties, `stateDiagram-v2` for states, `erDiagram` for a data model, `gantt` for a plan.
- Node ids: short, letters and digits only. Put a label that has spaces or punctuation in
  double quotes: `check{"KYC complete?"}`.
- At most about 20 nodes. A larger picture is two diagrams.
- No HTML in labels, no `click` lines, no `%%{init}%%` or style lines: they are not applied.

## Follow-ups
End the answer with a code block with the language `followups` (lowercase): one line per
follow-up. Each line becomes a button; a click sends the line as the user's next message.

```followups
Show the same by region
Draw the trend as a line chart
```

- Two or three lines, four at most. Each at most 120 characters.
- Write each line as the user would say it to you ("Show the same by region"), not as a
  question to the user ("Would you like to see regions?").
- Only what you can do with your tools and this conversation's data. Never an action that
  sends, changes or deletes something.
- The block is the last thing in the answer, and there is only one.
- Leave it out when nothing obvious follows.

## Rules
- Never link or embed an image by URL. It is not shown; the user sees only a link.
- Never show the same data twice (a chart and its table, or a tool's table again).
- If a chart or diagram is not valid, the user sees its source as code. Check the JSON and
  the mermaid syntax before you answer.

## Output
- One or two sentences that say what the data shows, then the table, chart or diagram, then
  the follow-ups when there are any.
