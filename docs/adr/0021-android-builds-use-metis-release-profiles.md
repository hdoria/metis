---
status: accepted
date: 2026-12-14
---

# 0021. Android builds use Métis release profiles

## Context

Tolaria added distinct Android build profiles and a stable Play package (TOL-555). Métis has its own Expo application and bundle identifiers. The development package already exists and should continue to install separately from a store build.

## Decision

Use `apps/mobile/eas.json` to define a development APK, an internal preview APK and a production Android App Bundle. The preview and production profiles use `io.github.hdoria.metis.mobile` and leave version-code allocation to the Métis Expo project. Android release builds disable PNG re-encoding so the bundled starter vault keeps its checksums. Android-only build inputs are excluded from the iOS OTA fingerprint. Use the existing Métis privacy page for Android distribution.

## Consequences

An operator needs a Métis-owned Expo project and its signing credentials before building for distribution. Running EAS from `apps/mobile` with `--platform android` selects the Android lane. Expo updates remain off on these profiles. The profiles prepare build artifacts without submitting them to Google Play.
