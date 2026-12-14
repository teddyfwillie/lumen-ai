---
name: Notebook Visuals
description: Design colorful sketchnote-style notes and illustrated diagrams for the Lumen AI notebook (diagram styles, nodes, icons, colors, captions, handwritten notes, and automatic page continuation). Use when adding notes, mind maps, flows, timelines, comparisons, hierarchies, or any visual explanation to a notebook page.
---

# Notebook Visuals

Use this skill whenever notebook content should be written or drawn for the
user: study notes, summaries, explainers, concept maps, process diagrams,
timelines, comparisons, and page layouts.

The reference look is a colorful handwritten study page: a bold heading, a
central idea, branching or stepped structure, small icons, short explanatory
labels, a takeaway caption, and a few color swatches or doodle accents. Aim
for that, not a bare black-and-white flowchart.

## Rules that keep pages readable

1. **One idea per element.** A heading, a paragraph, a list, a table, or a
   diagram. Never pack a whole explanation into one enormous text block.
2. **Short labels, detail underneath.** Node labels should be 1–4 words. Put
   the explanation in `detail`, a caption, or a following paragraph.
3. **Never cut a diagram.** A diagram is laid out as one atomic block. If it
   does not fit, the notebook continues it on a new page; do not shrink or
   drop nodes to force it onto the current page.
4. **Let notes flow.** Notes are paginated automatically at block boundaries.
   Write the full answer; do not shorten it to fit a page. Do not call
   `create_page` just because content is long. Only create a page when the
   user asks for one or an intentionally separate section is needed.
5. **Handwriting by default.** Text, sticky notes, and lists use the notebook’s
   handwriting face unless the user asks for `sans`, `serif`, or `mono`.
6. **No geometry from the model.** Do not invent x/y positions. The client
   places every element in free space and avoids overlap.

## Choosing a diagram style

| Idea | `style` | Shape |
| --- | --- | --- |
| A sequence or process | `flow` | Nodes step across or down with arrows |
| One central idea with branches | `mindmap` | Root in the middle, branches around it |
| Repeating stages | `cycle` | Nodes around a ring |
| Chronology or history | `timeline` | Alternating cards on a time spine |
| Two sides or trade-offs | `comparison` | Two columns split by a divider |
| Parent/child or taxonomy | `hierarchy` | Root at the top, levels below |
| Unsure | `auto` | The client infers the best structure |

`auto` is the right default for most requests because it detects rings, trees,
and explicit edge structure. Use an explicit style only when it makes the idea
clearer than the inferred one.

## Building a good `add_diagram` call

- **Title:** short and concrete, e.g. “How photosynthesis works”.
- **Nodes (2–10):** each needs a unique `id` and a short `label`.
  - `detail`: one short line of explanation, not a paragraph.
  - `icon`: one relevant emoji, e.g. `🌱`, `⚡`, `🧠`, `⚙️`, `📈`.
  - `color`: one of `violet`, `sky`, `emerald`, `amber`, `rose`, `slate`.
  - `shape`: `rectangle` (default) or `ellipse` for a softer emphasis.
- **Edges:** `{ from, to, label? }`, using node ids. Keep edge labels to 1–3
  words (“then”, “causes”, “needs”, “yes”, “no”). Omit edges for a grouped
  mind map; the client connects the root automatically.
- **Caption:** one sentence that states the takeaway a reader should remember.
- **Direction:** `auto` unless a horizontal/vertical reading order matters.

Color guidance:

- Use one dominant color for the main path and two or three accents for
  categories, causes, or outcomes.
- Repeat a color for nodes that belong to the same group.
- Keep the caption and background quiet so the diagram stays legible.
- Vary `shape` sparingly; use `ellipse` for a starting point, outcome, or
  central idea.

## Building good notes

- Start with a heading that names the topic. Use a second-level heading for a
  new section.
- Follow with a short paragraph that frames the idea, then bullets for
  detail. Use a table only for genuinely tabular data, and a code block or
  equation only when the content is code or math.
- Use a sticky note for one memorable definition, formula, or reminder—not
  for long prose.
- Put a diagram before or after the prose that explains it, never inside a
  paragraph.
- Prefer concrete examples, numbers, and cause/effect language.
- If the page template has named writing sections, send each block to the
  matching `section` id rather than putting everything in one region.

## Examples

### Mind map

```json
{
  "title": "The water cycle",
  "style": "mindmap",
  "caption": "Water moves between the ocean, air, and land in a continuous loop.",
  "nodes": [
    { "id": "water", "label": "Water cycle", "icon": "💧", "color": "sky" },
    { "id": "evap", "label": "Evaporation", "icon": "☀️", "detail": "Sun turns water into vapor" },
    { "id": "cond", "label": "Condensation", "icon": "☁️", "detail": "Vapor cools into clouds" },
    { "id": "precip", "label": "Precipitation", "icon": "🌧️", "detail": "Water falls as rain or snow" },
    { "id": "collect", "label": "Collection", "icon": "🌊", "detail": "Water gathers in rivers and oceans" }
  ]
}
```

### Comparison

```json
{
  "title": "Mitosis vs. meiosis",
  "style": "comparison",
  "caption": "Mitosis copies a cell; meiosis makes sex cells with half the chromosomes.",
  "nodes": [
    { "id": "m1", "label": "Mitosis", "detail": "One division", "color": "violet", "icon": "🧬" },
    { "id": "m2", "label": "Two identical cells", "detail": "Same chromosome number", "color": "violet" },
    { "id": "m3", "label": "Meiosis", "detail": "Two divisions", "color": "emerald", "icon": "🧬" },
    { "id": "m4", "label": "Four sex cells", "detail": "Half the chromosomes", "color": "emerald" }
  ]
}
```

### Process with labeled edges

```json
{
  "title": "From question to answer",
  "style": "flow",
  "direction": "horizontal",
  "caption": "A tight loop turns a question into a tested answer.",
  "nodes": [
    { "id": "ask", "label": "Ask", "icon": "❓", "color": "sky" },
    { "id": "search", "label": "Search", "icon": "🔎", "color": "violet" },
    { "id": "test", "label": "Test", "icon": "🧪", "color": "amber" },
    { "id": "learn", "label": "Learn", "icon": "💡", "color": "emerald" }
  ],
  "edges": [
    { "from": "ask", "to": "search", "label": "then" },
    { "from": "search", "to": "test", "label": "then" },
    { "from": "test", "to": "learn", "label": "then" },
    { "from": "learn", "to": "ask", "label": "repeat" }
  ]
}
```

## Final check

Before sending content, ask:

- Does the diagram show a relationship that prose alone would hide?
- Does every node have a short label, and is its detail actually useful?
- Is there a title and a takeaway caption?
- Is the color use intentional rather than random?
- Will the notes still read correctly if they continue onto a second page?
