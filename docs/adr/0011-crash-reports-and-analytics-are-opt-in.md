---
status: accepted
date: 2026-11-14
---

# 0011. Crash reports and analytics are opt-in

## Context

I want to know when Métis crashes and which features people use. I also built it for people who keep client files, health notes and contracts in their vault, and they should decide whether any data leaves the machine.

## Decision

Both crash reporting (Sentry) and product analytics (PostHog) are off until the user turns them on.

- Settings hold three fields: `telemetry_consent`, `crash_reporting_enabled` and `analytics_enabled`. All three start as `null`, which means "not asked yet" and behaves like off.
- Sentry starts only when `crash_reporting_enabled` is `true` and the build has a DSN compiled in (`init_sentry_from_settings` in `src-tauri/src/telemetry.rs`). Toggling the setting re-initializes it.
- Sentry's `before_send` hook runs `scrub_paths`, which removes absolute file paths from the message, so a vault path like `/Users/sumi/sumi/project-lins-estate.md` never reaches Sentry.
- Analytics runs only when `analytics_enabled` is `true` and the build has a PostHog key (`src/hooks/useTelemetry.ts`). Events carry the anonymous id from settings.

A build without a DSN or a key sends nothing, whatever the settings say. Mobile analytics stays off by default.

## Consequences

What it costs:

- Most people never opt in, so I see a fraction of crashes and usage. Some bugs reach me only through issues.
- The consent step, the settings and the re-init path are code that has to work on every platform.

What it makes easy:

- A law firm like Sumi Advocacia can run Métis on client matters without a privacy review of a telemetry pipeline.
- When someone does opt in, the reports are useful: symbolicated crashes from release builds, tagged with the release.
