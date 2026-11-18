# Private Kanban 0.2.0 implementation plan

> **For agentic workers:** Use the existing release pipeline and a separate reviewer. The current user explicitly requested the packaged Kanban installed on this Mac; proceed without another approval round.

**Goal:** Install a signed, notarized Apple Silicon Métis 0.2.0 containing the approved saved-View Kanban, preserving the current app for recovery.
**Architecture:** Reuse the clean managed worktree and draft-only macOS workflow. Version metadata is the only product-source change. Require exact-source quality CI, validate downloaded artifacts independently, then gracefully quit and replace the installed app.
**Tech stack:** React19, Tauri2/Rust, Node26/pnpm10.33, existing Apple Developer ID/Sentry/updater GitHub credentials.
**Spec:** User request to package the Kanban for local use; docs/macos-release.md and docs/sentry-setup.md.

## Global constraints

Private draft only, no public release or updater-feed publication. Keep previous v0.1.0/v0.1.1 drafts unchanged. Do not export/recreate signing or updater keys. Keep io.github.hdoria.metis identity, consent, source maps/symbol matching and credits. Test only disposable vaults; installed app may launch for the requested normal use, without synthetic changes to personal notes. Preserve a verified0.1.1 backup; no force quit or discarding drafts.

## Review focus

Version/source mismatch must fail before packaging. The four app version locations must equal0.2.0 and retain all code from main19e24a4.
A stale installer must not replace the app: sourceSHA, checksums, signatures, stapled tickets and mounted app must agree.
Signing/symbol matching must use existing pipeline credentials without printing/exporting secrets.
A partial replacement must leave a recoverable old app; only replace after graceful process exit.
No real vault is used for verification; the final normal app launch is user-authorized, not a note-mutation test.

### Task1: Release metadata and source checks

Files: package.json, src-tauri/Cargo.toml, src-tauri/Cargo.lock, src-tauri/tauri.conf.json. Root owns this plan; metadata worker owns those four files only.

- [ ] Set all four app versions to0.2.0 without changing dependencies/identity.
- [ ] Run release guard/keychain tests, lint, build, Rustfmt/lockedcheck and macOS release plan on clean committed source.
- [ ] Independent fresh-context review of metadata, source ancestry and pipeline scope; commit/push main normally.

### Task2: Produce and independently verify private package

- [ ] Wait for successful ci.yml on exact version commit; dispatch release-macos.yml with explicit tagv0.2.0.
- [ ] Preserve failed-run evidence and diagnose actual failures without bypassing release gates.
- [ ] Download six draft assets; verify manifest/SHA256SUMS/updater signature metadata, DMG and read-only mounted app, Developer ID team, architecture/version/identity, hardened runtime, notarization/stapling/Gatekeeper and credits/resources.
- [ ] Separate artifact reviewer confirms package source includes Kanban and prior drafts remain unchanged.

### Task3: Install for local use

- [ ] Save a verified backup of installed0.1.1; gracefully quit app through its normal UI and preserve unsaved work.
- [ ] Stage/copy validated0.2.0, verify staged bundle, atomically replace installed path with rollback available.
- [ ] Verify installed bundle matches package and launch it for user use; inspect version/window without changing notes.
- [ ] Independent installed-artifact comparison; save actual source/build/install evidence and report version/mainSHA.

**Stop condition:** Validated0.2.0 installed and opened on this Mac, old app recoverable, private distribution boundaries preserved, evidence recorded. No public release, landing or mobile deployment.
