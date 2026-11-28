---
status: superseded
superseded_by: "0017"
date: 2026-11-22
---

# 0013. Métis keeps its own palette and skips the upstream color system

## Context

Métis follows Tolaria by cherry-picking upstream commits. On 2026-11-21 Tolaria shipped TOL-406 (its ADR 0307): one warm gray, a 50 to 950 scale per hue in `src/styles/palette.css`, semantic roles such as `--accent-<hue>-text`, `--shadow-strong` and `--state-selected`, and a `pnpm lint:colors` gate. Blue `#155DFF` stays its brand anchor. The change touches about 130 files.

Métis already has a brand, recorded in `docs/brand/metis.md`: pine green `#17463F`, light green `#79B9A5`, ivory `#F6F5ED`, text `#18332E`, border `#CCD9D2`. These values live in `src/index.css`; for example `--accent-blue` is the pine green there.

## Decision

Métis does not port TOL-406 or its follow-ups (`f4e610a33`, `16866dfb5`, `195fd004c`, `35d78bf9a`, `92cb05341` and the related lint and refactor commits). `src/index.css` stays the source of the Métis colors.

When a later upstream commit uses a token that only exists in the upstream color system, the port keeps the Métis value instead: `var(--accent-green-text)` becomes `var(--accent-green)`, and `--shadow-*` or `--state-*` roles become the literal values Métis already uses in that file. Before a port is merged, every `var(--…)` the diff adds must be defined in Métis.

## Consequences

What it costs:

- Ports that touch CSS or chip colors need a manual step, and a later upstream commit can depend on the color system badly enough that it has to be rewritten instead of picked.
- Métis does not get upstream's contrast gate, so chip contrast is checked by eye.

What it makes easy:

- The Métis identity stays in one file and does not drift toward Tolaria blue.
- Revisiting this means porting TOL-406 with the Métis colors as the anchors, in a new ADR that supersedes this one.
