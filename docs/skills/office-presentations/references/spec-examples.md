# Deck spec examples

## A whole deck

The arguments of one `documents_create_presentation` call. Fields a slide does not use are
`null`.

```json
{
  "title": "Q3 operations review",
  "subtitle": "Findings from the ticket and cost data",
  "file_name": "Q3 operations review",
  "slides": [
    {
      "layout": "bullets",
      "title": "Ticket volume is back to plan",
      "bullets": [
        { "text": "Open tickets fell from 45 to 31 in six weeks", "level": 0 },
        { "text": "Overdue tickets halved after the new triage rule", "level": 0 },
        { "text": "Two teams still above target", "level": 1 }
      ],
      "left": null, "right": null, "table": null, "chart": null,
      "notes": "Source: ticket export of 2026-11-30, all queues."
    },
    {
      "layout": "chart",
      "title": "Overdue tickets dropped after week 47",
      "chart": {
        "kind": "line",
        "categories": ["W45", "W46", "W47", "W48", "W49"],
        "series": [
          { "name": "Open", "values": [45, 42, 37, 33, 31] },
          { "name": "Overdue", "values": [9, 8, 6, 4, 4] }
        ]
      },
      "bullets": null, "left": null, "right": null, "table": null,
      "notes": "Triage rule went live on Monday of week 47."
    },
    {
      "layout": "two_column",
      "title": "Moving the archive saves more than it costs",
      "left": {
        "heading": "Costs",
        "bullets": [{ "text": "Migration: 3 weeks", "level": 0 }, { "text": "One-off licence fee", "level": 0 }]
      },
      "right": {
        "heading": "Savings",
        "bullets": [{ "text": "Storage cost down 12%", "level": 0 }, { "text": "No more manual exports", "level": 0 }]
      },
      "bullets": null, "table": null, "chart": null, "notes": null
    },
    {
      "layout": "closing",
      "title": "Next steps",
      "bullets": [
        { "text": "Roll the triage rule out to the two remaining teams", "level": 0 },
        { "text": "Decide on the archive move by 15 January", "level": 0 }
      ],
      "left": null, "right": null, "table": null, "chart": null, "notes": null
    }
  ]
}
```

## Common mistakes

- **A title slide in `slides`.** The deck's `title` and `subtitle` make it; start `slides`
  with the first content slide.
- **Numbers in bullets.** "Q1 12.4, Q2 14.0, Q3 15.1" is a `chart` (a trend) or a `table`
  (exact values), not a bullet.
- **Topic titles.** "Costs" says nothing; "Costs fell 12% after the move" is the message.
- **Too much text.** More than 6 bullets, or bullets that are sentences of 30 words, are cut
  onto a continuation slide. Put the detail in `notes`.
- **A chart's series of different length.** Each `values` list has one number per category,
  as JSON numbers (`12.4`, not `"12.4"` or `"12.4 m"`).
- **Two units in one chart.** Revenue in CHF and a margin in % are two charts.
