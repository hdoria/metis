---
status: accepted
date: 2026-11-22
---

# 0015. Map mode detects communities in the layout worker

## Context

[ADR 0014](0014-graph-map-mode-groups-notes-by-community.md) runs Louvain, the group matching and the anchor layout on the main thread whenever the notes or the links between them change in Map mode, and records that this is too slow at the 30,000 note target of ADR 0304: 254 ms at 30,000 notes and 100,000 links, a visible stall each time a note or link is added or removed while Map mode is open (issue #4).

## Decision

This ADR supersedes the "When it runs" and "Layout" parts of ADR 0014 that say detection runs on the main thread. The groups, the matching, the colors, the overlay and the saved names stay as ADR 0014 describes them.

- **Detection runs where the simulation runs.** The `load` command of the layout worker carries `map: { titles }` (the title of each note in snapshot order) instead of precomputed clusters. `SimulationLoop` asks a `CommunityTracker` for the groups of the snapshot (`graphCommunityTracker.ts`), builds the clusters for the simulation from them and starts the simulation. The same loop runs inline when workers are unavailable, so tests and old webviews behave as before.
- **The worker owns the previous result.** The tracker keeps the last result and the structure key of the notes and links it came from. A new detection matches it for color slots and anchors, as before. The key is computed in the worker from the snapshot (the main thread no longer computes `structureKey` at all). A `load` with the same key, such as a switch back from All links or a note save that reloads nothing, reuses the result and posts nothing, so the groups do not shuffle.
- **One message per detection.** The worker posts `{ communities }` once per new detection, after detecting and before the simulation's first frame. The result is made of arrays, plain objects and `Map`s, which structured clone carries. `createLayoutController` takes an `onCommunities` listener, and `useCommunities` keeps the latest result in state for the overlay, the node colors, the saved group names and the hover and focus reveal.
- **Pending detection never blocks.** In a Map view that has no result yet the graph shows with All links colors and no overlay until the first message arrives. When the notes change, the previous groups stay on screen until the new ones arrive; notes that joined since are gray until then. The layout reloads on the structure change itself (as the sync already reports it), not on the arrival of the result, so a result only recolors.
- **`detectCommunities(visible, previous)` keeps its signature.** It is a thin wrapper over `detectIn(canonical, previous)`, which the tracker calls, so other callers of the detection (a Timeline mode, tests) keep working.

## Consequences

What it costs:

- Entering Map mode, or changing the structure in it, starts the new layout later by the detection time (about 0.45 s at 30,000 notes and 100,000 links, measured in Chromium, against about 0.3 s on the main thread before). The graph keeps showing during that time, and the main thread stays free.
- Two loads in quick succession detect twice; the worker does not coalesce loads.
- A new map result is a structured clone to the main thread, about 30,000 note ids twice (the group of each note and the members of each group).

What it makes easy:

- The main thread no longer runs Louvain, the sorted graph or the anchor layout, and no longer computes the structure key on every change of the visible notes.

## Alternatives considered

- **Keep the key on the main thread and send it with the load.** Rejected: it kept 20 ms of work per structure change at 30,000 notes on the main thread for a value the worker computes from data it already has.
- **A second worker for detection.** Rejected: the simulation cannot start before the groups are known, so the two would only exchange messages; the existing worker already holds the previous result.
