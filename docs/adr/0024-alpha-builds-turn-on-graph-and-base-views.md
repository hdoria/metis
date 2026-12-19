---
status: accepted
date: 2026-12-18
supersedes: "0319 (Feature flag section only)"
---

# 0024. Alpha builds turn on the Graph and `.base` Views

## Context

ADR 0319 keeps `obsidian_bases` off on every channel, Alpha included, and reads no `.base` file unless `ff_obsidian_bases=true` is set. ADR 0304 puts the Graph behind `graph_layout`: on for the alpha release channel, off on beta and stable, and Métis adds a per-device switch in Settings.

Upstream Tolaria (8b81a3312, TOL-385 and TOL-389) turns both flags on in Alpha builds only, read from the build version baked into `VITE_SENTRY_RELEASE`, and off in Stable and dev builds whatever the channel. Taken as is, that would hide the Graph from Métis users who chose the alpha channel on a Stable build, which is the current Graph rollout.

The release channel is a per-device preference anyone can pick in Settings; the build is what the owner chose to ship. `.base` reading is new file parsing over the user's vault, so it should reach only builds the owner tagged as Alpha.

## Decision

**A genuine Alpha build turns on `graph_layout` and `obsidian_bases` by default.** `isAlphaBuild()` in `src/lib/telemetry.ts` reads `VITE_SENTRY_RELEASE`. A Métis desktop build is Alpha when its tag is `vX.Y.Z-alpha.N`, which `scripts/macos-release.mjs` bakes as `metis-desktop@X.Y.Z+alpha.N.<sha>`; the upstream form `2026.12.15-alpha.3` also counts. Stable, beta, web (`metis-web@<sha>`), dev and unset versions are not Alpha.

**`obsidian_bases` stays off outside Alpha builds**, on every release channel and regardless of PostHog. With it off no `.base` file is read.

**`graph_layout` keeps the Métis rollout outside Alpha builds**: on for the alpha channel, PostHog or off otherwise. Alpha builds only add to it.

**Manual overrides still win.** `ff_<name>` in localStorage, set by the Settings feature-flag section (shown in Alpha builds) or the Graph switch, overrides both defaults in either direction.

## Consequences

- Shipping `.base` Views to testers needs an Alpha tag; there is no channel switch for it.
- Packaging must keep the prerelease qualifier in `VITE_SENTRY_RELEASE`. A build pipeline that drops it, or one that never sets the variable (dev, current Linux builds), gets Stable defaults.
- The web build does not read `.base` files: its release name is never Alpha unless `METIS_WEB_RELEASE` carries an `-alpha.N` qualifier, and its backends have no `list_base_views` command, so `withBaseViews` falls back to YAML Views.
- Turning `.base` Views on for Stable is a new owner decision that supersedes this record.
