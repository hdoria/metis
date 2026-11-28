---
status: accepted
date: 2026-11-28
---

# 0017. Métis adopts the upstream color system, anchored on pine

## Context

ADR 0013 kept the Métis colors in `src/index.css` and skipped Tolaria's color system (TOL-406, upstream ADR 0307). A week later Tolaria shipped its desktop redesign (panel levels in upstream ADR 0313, motion in 0314, a stacked Kanban, compact date and status chips) on top of that system. Without it, about 75 of the 100 upstream commits since the last port conflicted. Most of those conflicts were on color tokens. Every later UI port would hit the same problem. Hugo chose to adopt the system and keep the Métis brand as its anchor.

## Decision

Métis ports TOL-406 and its follow-ups. `src/styles/palette.css` is the only place raw colors live, `src/index.css` maps semantic roles onto it exactly as upstream does, and `pnpm lint:colors` (part of `pnpm lint`) gates raw colors and contrast.

The brand enters through the palette, not through the roles. The `--blue-50…950` slots hold a pine scale: step 500 is the brand pine `#17463F` (light-mode accents and primary fills), step 400 is the brand light green `#79B9A5` (dark-mode accents). The other steps follow the OKLCH lightness ladder at hue 178. The upstream role names (`--accent-blue`, `--fill-primary`, `--state-selected`, `--link-color`) are kept, so links, bullets, primary buttons, focus and selection are pine and the role mappings in `src/index.css` stay equal to upstream. Warm grays and the other hues are upstream's.

The upstream blue survives as `--azure-50…950` with its own roles (`--accent-azure`, `-light`, `-text`, on the same steps upstream gives blue). A Type, property chip or highlight colored "blue" uses them (`ACCENT_COLORS.blue` in `src/utils/typeColors.ts`, the blue highlight in `EditorTheme.css`, `blue`/`blueSoft` in `apps/mobile/src/ui/theme/mobilePalette.ts`), so blue Types stay distinct from green and teal ones. The contrast gate checks azure like any other hue.

The light sidebar is the brand ivory: `--surface-sidebar` is `--ivory` (`#F6F5ED`) and the macOS glass veil is `--ivory-glass`. These two lines and the azure roles are the only places where `src/index.css` differs from upstream.

The mobile palette (`apps/mobile/src/ui/theme/desktopThemes.generated.json`) is regenerated from these tokens with `node --experimental-strip-types apps/mobile/scripts/generate-desktop-themes.ts` whenever a port touches them.

## Consequences

What it costs:

- Reading `--blue-*` or `--accent-blue` in code means pine, the brand accent. A new upstream use of `--accent-blue` as a color choice (not as the brand) has to move to `--accent-azure` by hand.
- Upstream changes to the light sidebar surface or its glass veil conflict with the ivory lines.
- Métis-only features (Graph Map and Timeline, calendar card styling) now go through semantic roles. Their few `color-mix()` tints became the nearest `--state-hover*` and `--border-subtle` roles.

What it makes easy:

- Upstream UI commits apply as written. A conflict on a color token means upstream changed a role, not that Métis diverged.
- Chip and button contrast is checked by `pnpm lint:colors` instead of by eye.

Supersedes [ADR 0013](0013-metis-keeps-its-own-palette.md).
