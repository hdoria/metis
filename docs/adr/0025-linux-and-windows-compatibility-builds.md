---
type: ADR
id: "0025"
title: "Linux and Windows compatibility builds run in GitHub Actions"
status: accepted
date: 2026-12-18
---

## Context

Métis builds on Linux and Windows, but the macOS release workflow is the only installer pipeline. Tolaria validates native WebKitGTK rendering as well as the packages for Linux and Windows. A Chromium benchmark does not measure WebKitGTK CPU painting, where window size can affect typing and scrolling latency.

## Decision

Build and inspect Linux x86-64 AppImage, Debian and RPM packages and the Windows x86-64 NSIS installer with a GitHub Actions workflow. Distribute those builds as expiring workflow artifacts. CD signing, macOS draft releases and the signed update feed keep their existing trust boundary.

Run the Tolaria render scenarios under Xvfb with disposable vaults. Compare a candidate and a cached passing main build back to back in each attempt. Apply the upstream absolute budgets to the fastest measured attempt and fail for a relative regression only if every paired attempt exceeds both comparison thresholds. Keep diagnostics in the workflow artifacts.

## Consequences

Users can try installers without compiling from source. The first Linux run uses absolute budgets until it records a passing main build. The workflow measures X11 software rendering. Actual Wayland and GPU behavior require separate platform testing.
