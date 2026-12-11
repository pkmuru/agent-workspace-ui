# Chart examples

Each example is a whole `chart` code block as it stands in an answer.

## A change over time, two series (line)

```chart
{
  "title": "Open tickets per week",
  "kind": "line",
  "data": [
    { "week": "2026-11-09", "open": 42, "overdue": 6 },
    { "week": "2026-11-16", "open": 37, "overdue": 4 },
    { "week": "2026-11-23", "open": 45, "overdue": 9 }
  ],
  "x": "week",
  "series": [
    { "key": "open", "label": "Open" },
    { "key": "overdue", "label": "Overdue" }
  ]
}
```

## Parts that add up, per category (stacked bar)

```chart
{
  "title": "Requests by channel and region",
  "kind": "bar",
  "stacked": true,
  "data": [
    { "region": "EMEA", "email": 120, "phone": 80, "chat": 45 },
    { "region": "APAC", "email": 60, "phone": 30, "chat": 70 }
  ],
  "x": "region",
  "series": [
    { "key": "email", "label": "Email" },
    { "key": "phone", "label": "Phone" },
    { "key": "chat", "label": "Chat" }
  ]
}
```

## Shares of a whole (donut)

```chart
{
  "title": "Portfolio by asset class (%)",
  "kind": "donut",
  "data": [
    { "asset": "Equities", "share": 55 },
    { "asset": "Bonds", "share": 30 },
    { "asset": "Cash", "share": 15 }
  ],
  "x": "asset",
  "series": [{ "key": "share", "label": "Share" }]
}
```

## Common mistakes

| Mistake | What the user sees | Write instead |
|---|---|---|
| Values as text: `"revenue": "12.4 m"` | An empty chart | `"revenue": 12.4`, with the unit in the title |
| A `key` in `series` that is not in `data` (`"Revenue"` for `"revenue"`) | An empty chart | The same spelling as in `data` |
| A trailing comma or a `//` comment | The JSON as code | Valid JSON only |
| The block inside a list item | The JSON as code | The block on its own lines, after the list |
| More than 8 series | Only the first 8 | Fewer series, or two charts |
| A pie with negative values or zeros | Those slices are missing | A bar chart |
| Revenue and a percentage in one chart | One of them flat at the bottom | Two charts |
| ` ```Chart ` or ` ```json ` as the language | The JSON as code | ` ```chart `, lowercase |
