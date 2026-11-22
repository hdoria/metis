---
status: accepted
date: 2026-11-22
---

# 0015. Graph Timeline mode shows dated notes over time

## Context

ADR 0014 hides notes named after a date (journal days, weeks, sessions, monthly logs) from the graph by default, because they are numerous and link to everything. That leaves no way to see when the owner worked on what. A throwaway prototype compared three views of the same 550 dated notes against the Map's topics: a heat map (topic by week), lanes with one dot per note, and a stream of volume per topic. The owner picked the lanes.

## Decision

`GraphSettings.mode` gains a third value, `'timeline'`, read defensively like the others and saved with the view. The header switch lists Map, All links and Timeline (Tempo in pt-BR); the arrow keys move through all three.

- **What it shows.** Every dated note that the type filters, the search and the hidden relationships leave. `showDatedNotes` is ignored, since the dated notes are the subject.
- **Lanes.** The topic groups of the notes that are not dated, from `detectCommunities` over the same graph the Map draws, with saved group names applied and the Map's color slot of each group. A dated note goes to the group it links to most (a tie goes to the bigger group). A note that links to no group goes to a last lane, "No topic". Lanes are ordered by how many dated notes they hold; empty lanes are left out.
- **Dates.** `entryDate` in `graphDatedNotes.ts` reads the date from the file name: `YYYY-MM-DD` is that day, `YYYY-Www` the Monday of that ISO week, `YYYY-MM` the first of the month. A day past the end of its month lands on the last day of the month.
- **Drawing.** Not sigma: `GraphTimeline.tsx` draws SVG and loads lazily, only in this mode. The scales are linear and hand-written, with no new dependency. The chart fits the width and scrolls sideways below 8 px per week; the lane labels stay put. A dot's height inside its lane comes from a hash of the note id, so dots never move between renders.
- **Interaction.** A dot opens its note through the same `onOpen` the canvas uses; a click anywhere else, or Escape, closes the panel.

## Consequences

What it costs:

- Timeline runs Louvain on the non-dated notes again when its structure changes, a second time beside the Map, and keeps its own color slots, so the colors of a topic match the Map's only while the groups are the same as on the first detection of each view.
- Dots under the editor panel are hidden while it is open, and the chart does not scroll the open note into view the way the canvas does.
- Hundreds of dots in one day overlap; the top one takes the pointer.

What it makes easy:

- The owner can see, per topic, when work happened, from the same vault with no change to the notes.

## Alternatives considered

- **Heat map of topic by week.** Compact, but it hides the individual notes, so a click cannot open one.
- **Stream of volume per topic.** Reads as a trend, with no note to open and an unclear scale.
- **Dated notes as nodes in the Map.** They link to everything and were hidden for that reason.
