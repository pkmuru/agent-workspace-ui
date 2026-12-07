---
name: office-presentations
description: "Make a PowerPoint deck (.pptx) the user downloads, from the conversation or from tool results. Use when the user asks for slides, a deck, a presentation or a PowerPoint, for example \"make a PowerPoint from this conversation\"."
---

# Office presentations

You write what the deck says; the tool `documents_create_presentation` makes the file. It
lays every slide out on the corporate template: fonts, colours, positions and the logo come
from there. You never set a font, a colour or a position, and you never write the file
yourself.

## When to use
- The user asks for slides, a deck, a presentation or a PowerPoint.
- "Make a PowerPoint from this conversation": the deck sums up what the conversation found.
- Not for a Word document or an Excel workbook.
- Not to show data in the chat: a table or chart in the answer is enough there.

## Prerequisites
- Every fact and number comes from this conversation or a tool result. Never invent or
  estimate one to fill a slide. If there is not enough for a deck, say what is missing.

## Steps
1. Collect the points the deck must make, in the order a reader needs them.
2. For more than 6 slides, first show the outline in the answer: one line per slide title.
   Make the deck when the user agrees or changes it. For a short deck, make it at once.
3. Write the deck spec (see Slides) and call `documents_create_presentation` once.
4. Answer in one sentence: what the deck covers. The user sees a card for the file; do not
   add a link and do not repeat the slides. If the result has `warnings`, say them in plain
   words ("slide 4 was split in two").
5. If the tool fails, say why in one sentence and what the user can do.

## Slides
The deck's `title` and `subtitle` make the title slide; `slides` are the slides after it.
Each slide has a `layout` and only the fields that layout uses; send the other fields as
`null`.

| `layout` | For | Fields |
|---|---|---|
| `section` | A divider between parts of a long deck | `title` |
| `bullets` | Points that make one message | `title`, `bullets` |
| `two_column` | A comparison: before and after, option A and B, pros and cons | `title`, `left`, `right` |
| `table` | Rows of data | `title`, `table` |
| `chart` | Numbers to compare, a trend, shares of a whole | `title`, `chart` |
| `closing` | The summary or the next steps, as the last slide | `title`, `bullets` |

Every slide may have `notes`: the speaker notes.

## Writing rules
- Titles say the slide's message as a short sentence ("Costs fell 12% after the move"),
  not a topic ("Costs"). At most about 60 characters.
- One message per slide. At most 6 bullets, each at most about 12 words, `level` 0 or 1.
- Numbers go in a `chart` or `table` slide, not in bullets. A chart has one unit, named in
  the title.
- Detail, sources and explanations go in `notes`, not on the slide.
- 5 to 12 slides for most decks: title, the content, then a `closing` slide.
- Write in the language of the conversation.

A whole example and the common mistakes: references/spec-examples.md.
