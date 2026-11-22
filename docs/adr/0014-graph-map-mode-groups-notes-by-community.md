---
status: accepted
date: 2026-11-22
---

# 0014. Graph Map mode groups notes by community

## Context

The Graph layout (ADRs 0304 and 0306, ported from Tolaria) draws every link. With about 1,500 notes and 10,000 links it renders as one hairball: nothing tells one area of the vault from another. A throwaway prototype showed that detecting communities with Louvain, laying each group out around its own anchor and drawing one line per pair of groups makes the same vault legible. Tolaria has nothing like it, so this is a deliberate departure from upstream.

Louvain without a seed is not stable. Twenty runs on the same vault gave between 16 and 20 groups, so colors and group names would change on every open.

## Decision

The graph has two views, switched from the header and saved per view: **Map** and **All links**. `GraphSettings.mode` is `'links' | 'map'`, read defensively in `src/collections/graphSettings.ts`, and defaults to `'links'`, which is the graph exactly as ADR 0306 describes it.

- **Communities.** `graphCommunities.ts` runs `graphology-communities-louvain` (MIT, new dependency) over the visible notes with a fixed-seed random generator, after sorting notes and links by id, so the same notes always give the same groups. A community of at least 5 notes is a named group, ordered by size and named after its best-connected note. Smaller ones are in no group (`-1`), gray, with no outline. The size order is only the group's position. Its color is a separate slot: each new detection matches its groups to the previous ones by shared notes (largest overlap first, at least half of the smaller group shared), so a group keeps its color slot when another group overtakes it in size, and its anchor starts where it was. Groups with no match take the first free slot.
- **When it runs.** The groups are detected again only when the set of notes or the links between them changes, tracked by a hash of the sorted note ids and link pairs (`structureKey`). Saving a note, renaming it, or moving a settings slider leaves the groups, the layout and the velocities alone.
- **Layout.** The groups are laid out first as heavy nodes joined by their link counts (d3-force, synchronous, tens of nodes), giving one anchor per group. The `load` command of the layout worker takes an optional `clusters` (group per note and anchor per group). With it, `forceX` and `forceY` pull each note to its group's anchor, and links between two named groups keep 3% of their strength. Without it nothing changes. Switching mode sends `load` again from the current positions, so the notes glide to the new arrangement.
- **Drawing.** Notes take their group's color and links inside a group a faint copy of it. Links between groups are transparent but stay in the graph. While a note is hovered or focused, its links to other groups get a color back (the group color of the far end) and go hidden again afterwards; the neighbours are emphasised either way. `GraphMapOverlay.tsx` draws an outline per group (hand-written convex hull, no new dependency) and one curve per pair of groups with 5 or more links on a 2D canvas under the WebGL canvas, and a title with the note count above each group as HTML. The outlines are computed in graph coordinates when notes move; after every sigma frame only their corners are converted to the screen, because the camera is affine. Note titles appear one zoom step closer than in All links (the saved setting is unchanged). User color groups apply only in All links.
- **Switch.** `GraphModeSwitch.tsx` is the `graphMode` header control of the Graph layout. It saves through `graph.onChange({ mode })`, which reports `graph_filter_changed` with the key `mode`.

To keep upstream cherry-picks clean, the new logic lives in new files and the upstream files take small hooks only (`graphSimulation.ts`, `graphSimulationLoop.ts`, `graphLayoutClient.ts`, `graphCanvasHooks.ts`, `graphPalette.ts`, `GraphCanvas.tsx`).

## Consequences

What it costs:

- Louvain, the anchor layout and a second sorted graph run on the main thread, only when the notes or the links between them change in Map mode (not on a save or a setting change). Measured with Node, 7 runs each, on synthetic graphs (`bench-communities.mts`): at 30,000 notes and 100,000 links the median is 254 ms (max 263 ms); at 1,500 notes and 10,000 links it is 12 ms (max 14 ms). Computing the structure key on every change of the visible notes costs about 20 ms at 30,000 and 2 ms at 1,500. The 50 ms budget the plan set for work on the main thread is exceeded at 30,000 notes. Moving detection into the layout worker is the recorded follow-up, pending the owner's decision; until then a 30,000 note vault blocks the main thread for about a quarter of a second when its structure changes in Map mode.
- Group colors reuse the 7 accent hues, so past 7 groups a color repeats a little lighter. The outline and the title tell the groups apart.
- A new dependency, and a merge to keep in mind when upstream changes the same files.
- The fixed seed makes the result repeatable, not meaningful: a small change to the links can still move a note to another group.

What it makes easy:

- A vault of thousands of notes reads as a map of areas, with the strongest links between areas visible at once.
- All links stays a one-click away and unchanged, so nothing is lost for small vaults.

Out of scope, left as proposals: switching mode by zoom, clicking a title to zoom into the group, renaming a group, preferring Project or Area notes to name a group.

## Alternatives considered

- **Replace the graph with the map.** Rejected: small vaults and link-by-link inspection are better served by All links.
- **Color by type only.** That is today's view, and it does not separate areas.
- **A community plugin for sigma edge curves.** `@sigma/edge-curve` targets sigma 3 and does not work with the sigma 4 renderer used here, so the curves are drawn on the overlay canvas.
