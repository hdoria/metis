# macOS icon correction implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the packaged and running Métis macOS icon transparent gutters and rounded corners while preserving its artwork.

**Architecture:** Generate dedicated macOS assets using deterministic SVG composition and the existing Tauri renderer; select them only in the macOS runtime. Preserve the existing ICNS bundle path and all other platforms.

**Tech Stack:** Existing Tauri/Rust, Node built-ins and pinned Tauri CLI; no dependency changes.

**Spec:** `docs/superpowers/specs/2026-11-17-macos-icon-design.md`

## Global Constraints

- Preserve Métis artwork, colors, theme selection, vault-color mapping and alpha during recoloring.
- Use a 1024px transparent canvas, centered 824px tile at (100,100), radius 185px, with consistent scaling. These dimensions are our implementation choice, not a claim that the user supplied them.
- Keep non-macOS assets and behavior and updater/Sentry/credential/license configuration unchanged. Align only package, Cargo package/lock and Tauri release versions to 0.1.1. No dependency versions, Icon Composer migration or public distribution.
- Test only disposable profiles/preview apps; do not read real vaults, close the running app or overwrite an installed app.

## Review Focus

- Runtime theme changes must not restore opaque corner pixels: test actual bytes selected for both modes.
- The ICNS must contain the corrected largest PNG representation and transparent legacy masks; inspect all representations.
- Recoloring partially transparent edges must leave alpha unchanged: add a focused regression.
- Non-macOS runtime constants must retain their original source paths: check conditional selection and cross-platform compilation boundaries.
- Regeneration must preserve the original artwork/platform assets and produce the same macOS outputs: verify source hashes and a second generation without drift.

---

### Task 1: Correct static and runtime macOS assets

**Files:** Create `scripts/generate-macos-icons.mjs`, `src-tauri/icons/macos-512x512.png` and `src-tauri/icons/macos-512x512-dark.png`; modify only `src-tauri/icons/icon.icns`, `src-tauri/src/app_icon.rs` and a generator command in `package.json`.

**Interfaces:** Existing `AppIconMode::png_bytes` and `update_app_icon_for_theme` remain unchanged. On macOS the two source constants select the dedicated PNGs; other platforms retain the existing paths. Add `pnpm icons:macos` for deterministic generation. Use Node built-ins and the pinned Tauri CLI, temporary SVG wrappers containing unchanged source artwork, and temporary output directories. Copy only the three approved outputs after rendering succeeds; always clean temporary files. Prefer the highest-quality existing artwork for the ICNS; retain the existing mode artwork for the two runtime variants.

- [x] Add meaningful failing Rust asset checks: both selected mode PNGs and the largest ICNS PNG must have transparent gutters/corners, centered bounds at approximately 80.5% of the canvas, and opaque interior. Inspect legacy ICNS masks too. Add alpha-preserving recolor coverage. Run the focused icon tests and record RED against current opaque assets.
- [x] Implement deterministic SVG framing and the generator, generate only the macOS assets, and conditionally select the PNGs in the runtime. Preserve source artwork, tint rules and main-thread/native behavior. No unrelated refactor.
- [x] Run focused Rust tests and `cargo check --locked`; verify all ICNS representations, original/non-Mac asset hashes, regeneration determinism, and visual previews at normal Dock sizes. Record exact commands/results and limitations.
- [x] Commit only assigned files with `fix(macos): normalize dock icon shape and padding`, write the implementation report and await independent spec/quality review. Never push, install or spawn agents.

### Task 2: Align the private correction release version

**Files:** Modify only `package.json` version, `src-tauri/Cargo.toml` package version, `src-tauri/Cargo.lock` root `metis` package version and `src-tauri/tauri.conf.json` version.

**Interfaces:** All four release versions become exactly `0.1.1`; the existing `v0.1.0` draft remains untouched. No dependency, key, workflow, feature or asset changes.

- [x] Update the four version fields, preserving every dependency/lock entry and Task 1 generator command. Do not replace all `0.1.0` lock entries.
- [x] Run the existing release guard tests, version-related tests, focused native icon tests and `cargo check --locked`. Confirm metadata consistency and unchanged dependency graph. No new tests that merely mirror the metadata edits.
- [x] Commit assigned files with `chore(release): prepare private macos v0.1.1`; verify `pnpm release:macos plan v0.1.1` from a clean checkout and report actual results for scoped independent review. No pushes, workflow dispatch or credentials access.

### Integration and delivery

- [ ] Obtain a fresh combined review, including the separately prepared Kanban proposal's builder check. Resolve material findings with focused checks.
- [ ] Run lint, locale validation, frontend build, relevant native/release tests, full application tests and targeted CodeScene analysis. Preserve the actual pre-push hook.
- [ ] Integrate on main and confirm hosted CI. Preserve the identical untracked research note in the original checkout through comparison and an external backup before removing only that owned duplicate.
- [ ] Dispatch the existing private macOS release workflow for `v0.1.1` on verified main, using its existing GitHub credentials. Download and independently verify the new draft's exact packaged ICNS/runtime source provenance. No earlier draft replacement, public release, key export or installed-app overwrite. Record native preview/package evidence and actual limitations.
- [ ] Present the completed icon correction and concrete Kanban scope; request only genuinely remaining installation/product decisions after the artifacts are reviewable.

## Implementation evidence

`93725fb` implements the six-file correction. Ten focused native tests and `cargo check --locked` passed after four asset checks first reproduced the opaque-corner failure. Independent review approved the source, all ICNS payloads, geometry and 56 preserved assets. CodeScene checked both eligible changed files without introduced degradation. Repeated generation produces identical hashes for all three macOS assets.

An isolated Cocoa preview loaded the shipping ICNS and applied both runtime PNGs through NSApplication. The images read back from the native API retained transparent corners and an opaque center. Automated window/Dock screenshot capture timed out; an actual Dock screenshot is not claimed. The helper terminated without opening Métis or a vault. Full integration and private-package results follow in the final handoff for the delivered source SHA.

The Kanban proposal received a separate builder check. It now specifies local optimistic concurrency while retaining offline Git conflict resolution, and preservation between updated clients rather than impossible retroactive compatibility. The first-delivery scope remains a product decision: saved Views (recommended) or also folders/types.

Release metadata follow-up: `45915fa` changes only four version lines to 0.1.1. Independent review approved 71 release guards, six frontend version tests, 15 native tests and locked compilation. The source plan accepted clean HEAD. Exact hosted CI, new private draft contents and preservation of the initial draft remain explicit delivery gates, not claims established by the source diff.
