# Métis macOS icon correction

## Approved outcome

The user agreed to correct the square macOS icon first and evaluate Kanban separately. Preserve the Métis artwork and colors. Correct the packaged ICNS and the PNGs used by `setApplicationIconImage:` so opening the app or changing its theme cannot restore a full square. Kanban application code is outside this correction; its proposal is a separate deliverable.

## Diagnosis and approach

The existing light/dark 512px PNGs and the ICNS have opaque corners. The native runtime overrides the bundle icon with these PNGs. Fixing only the ICNS cannot fix the running Dock icon. Existing SVG sources embed the approved raster artwork; use deterministic SVG composition and the already pinned Tauri icon renderer, preserving the original artwork bytes. This is a native asset-generation correction, not a logo redesign.

Considered alternatives: Icon Composer adds a new Xcode/toolchain requirement without validated upstream distribution; runtime-only clipping leaves the packaged/Finder icon wrong. Use dedicated macOS PNGs plus the existing ICNS path. Other platforms keep their current assets.

Geometry is an implementation call: a 1024px transparent canvas, a centered 824px tile at (100,100), and rounded corners with radius 185px, scaled consistently for every representation. The foreground artwork is uniformly fitted into the tile and clipped only at its boundary. Do not add new symbols, colors, shadows or reinterpret the mark.

## Required behavior

- The bundle ICNS and both macOS runtime PNGs have transparent outer gutters and rounded corners, with a centered, opaque interior and matching proportions.
- Preserve existing theme selection, vault-color mapping, native main-thread dispatch and non-macOS behavior. In particular, recoloring must preserve alpha.
- Retain the existing artwork/source files for web, mobile, Windows and Linux. The generator writes only dedicated macOS PNGs and `src-tauri/icons/icon.icns`, after successful rendering of all outputs, and cleans temporary output.
- Use existing dependencies and the ICNS fallback. No Icon Composer, Xcode migration, updater/Sentry/credential/license changes, public release or automatic modification of an installed application.
- Prepare version 0.1.1 with the existing GitHub draft-only signed/notarized pipeline after quality CI succeeds for the exact source. Update only the four release-version fields; preserve all dependency versions and the updater public key. Preserve earlier artifacts and the 0.1.0 draft. Installation or closing an open application is a separate final action.

Release-route correction: the initial local build stopped before running commands because the local updater key files are absent. GitHub lists all nine required release secret names. The signing run will verify that their values work. Use that established CI boundary without exporting or recreating a key. The existing 0.1.0 draft belongs to different source and cannot be replaced under release policy; the patch increment is an implementation decision needed for the new private package, not a new product feature.

## Acceptance and stopping condition

First reproduce the opaque-asset failure with focused Rust tests. Then pass native icon tests, Rust compilation, lint, locale validation, frontend build, affected release tests and the normal quality CI. A fresh reviewer checks the implementation and asset geometry. Verify the exact assets in an isolated native preview and in the private packaged app when available; test no real vault. Record actual platform limitations. Integrate verified source on main and retain a concrete Kanban proposal for review.

## Primary references

- Apple explains treatment of existing rounded Mac icons: https://developer.apple.com/videos/play/wwdc2025/220/
- Tauri icon renderer CLI already pinned in the project: `pnpm exec tauri icon --help`.
- Upstream investigation, including distribution limits: `docs/research/2026-11-17-tolaria-followups.md`.
