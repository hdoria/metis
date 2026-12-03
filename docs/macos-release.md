# Automated macOS draft releases

This workflow prepares an Apple Silicon installer for macOS 11 or later. It signs with Popcode's existing Developer ID, uploads matching Sentry debug information, notarizes the app and DMG, and attaches the validated installer and its signed updater archive to a **draft** GitHub release. It never publishes a release; installed copies see an update only after a person publishes it.

The configured tldraw key is an evaluation license that expired on 2026-11-27. tldraw 4.5 hides the whiteboard five seconds after it opens in any build carrying an expired evaluation key, including the desktop app. `v0.4.0` was published on 2026-11-29 with that key at the owner's decision. Since 2026-12-03 the repository is public ([ADR 0019](adr/0019-the-repository-and-its-releases-are-public.md)), so a published release reaches everyone, whiteboard limitation included, until a release carries the continued license. GitHub draft assets are visible only to repository users with write access. The workflow does not upload public Actions artifacts. The landing's download button points to `https://metisapp.com.br/download/macos`, a temporary redirect in `vercel.json` to `releases/latest/download/Metis_aarch64.dmg`. The draft step uploads an unversioned copy of the disk image under that name, so publishing a release moves the button to it with no landing change. Drafts and prereleases are not "latest". Publishing a hotfix for an older version with GitHub's default "Set as the latest release" moves both the button and the updater back to it, so uncheck it in that case.

## Source and version policy

The initial draft is `v0.1.0`; the current private correction is `v0.1.1`. Preserve the initial draft and its source. The tag's SemVer must match `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`, with the root package version aligned in `Cargo.lock`. A checkout must be clean. If the tag exists, it must point to the checkout's exact commit. Draft creation additionally requires the `hdoria/metis` repository, source on main history and a successful `ci.yml` run for that same commit.

Historical calendar-version scripts are retained for their existing callers. This workflow uses the separate `scripts/macos-release.mjs` commands. An existing published release is immutable to this automation. Replacement of attachments is allowed only on a draft with the same tag and exact source SHA.

## Commands

```sh
pnpm release:macos plan v0.1.1
pnpm release:macos build v0.1.1
pnpm release:macos draft v0.1.1
```

`plan` validates source/version and prints non-secret metadata. `build` requires an Apple Silicon Mac, Node 26, Rust and Sentry CLI 0.49.0. It creates outputs under `src-tauri/target/metis-release/<tag>-<source-sha-prefix>/`. Existing output directories are preserved rather than silently overwritten. Keep the source checkout at the build's SHA when running `draft`.

Local builds read only the Métis files `~/.config/metis/observability/sentry.env`, `~/.config/metis/licensing/tldraw.env` and `~/.config/metis/signing/updater.env` (`TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`). Signing uses the existing Popcode identity in Keychain and the `metis-popcode` notarization profile. Add `~/.cargo/bin` to the command's PATH if needed. Existing signed packages and installed applications are not replaced.

If the updater key is configured only in GitHub, use the existing CI workflow rather than exporting or recreating it for a local build. Select `v0.1.1` explicitly when dispatching this correction; the workflow form's historical default is `v0.1.0`.

## CI setup

The workflow is `.github/workflows/release-macos.yml`. It runs on version-tag pushes or manual dispatch from main. Wait for the normal quality CI on the source commit to pass, then open GitHub Actions → macOS draft release → Run workflow and enter the matching version tag. It uses a standard `macos-15` ARM runner, pinned Node/Rust/Sentry tooling, no external cache and no Actions artifacts.

The runner needs these repository secrets:

| Secret | Purpose |
| --- | --- |
| `METIS_APPLE_CERTIFICATE` | Base64-encoded, password-encrypted project Developer ID PKCS#12 |
| `METIS_APPLE_CERTIFICATE_PASSWORD` | Password for that PKCS#12 |
| `METIS_APPLE_NOTARY_PASSWORD` | App-specific password for the documented Popcode Account Holder |
| `METIS_SENTRY_AUTH_TOKEN` | Dedicated Popcode organization `org:ci` token |
| `METIS_SENTRY_DESKTOP_DSN` | Existing frontend error-reporting destination |
| `METIS_SENTRY_NATIVE_DSN` | Existing native error-reporting destination |
| `METIS_TLDRAW_LICENSE_KEY` | The currently authorized whiteboard key |
| `METIS_UPDATER_PRIVATE_KEY` | Contents of the Tauri updater private key (`~/.config/metis/signing/updater.key`) |
| `METIS_UPDATER_KEY_PASSWORD` | Password of that private key |

Only the last two missing interactive credentials need manual entry on this Mac. The private helper `~/.config/metis/signing/configurar-release-ci.command` guides Apple app-specific password entry and Sentry reauthorization/token creation. Values go directly to GitHub secrets and a private recovery file outside Git. Never paste them in chat or source files. Existing certificates are reused; no Fastlane nuke/revocation is part of release setup.

The CI creates a disposable keychain and notarization profile. Cleanup runs even on failure and restores the prior keychain search list. The local Keychain database and local OAuth refresh credentials are not copied to GitHub. Apple identity/team are fixed to Popcode team `C42XKG5G6X`.

The build step sets Node's old-space heap to 4096 MiB. The standard ARM runner's default heap was 2144 MiB and exhausted memory while generating the hidden source maps. Failed child commands report only a numeric status, an allowed signal and a fixed error classification; captured output and credentials remain suppressed.

## Build and verification sequence

1. Build the frontend with hidden source maps. Sentry injects debug IDs and uploads the corresponding maps. Remove maps from the shipped frontend and hash its assets.
2. Compile the native binary without rerunning Vite. Locate the dSYM whose arm64 UUID matches that binary and upload it with source information. Fail if the frontend changed after its upload.
3. Use Tauri to bundle/sign the app only. Copy it into the release output, verify bundle ID, version, arm64 architecture, Popcode team, hardened runtime and actual MCP/docs/legal resources.
4. Submit a ZIP of that app using notarytool, require `Accepted`, retrieve its log, staple and validate the ticket.
5. Archive the stapled app as `Metis_<version>_aarch64.app.tar.gz` without AppleDouble or extended-attribute entries. Extract it into a scratch directory and verify the extracted app like the DMG payload: a single `Métis.app` root, identical executable, signature, resources and stapled ticket. Sign it with `tauri signer sign --app-version`, verify the minisign signature against the `plugins.updater.pubkey` shipped in `tauri.conf.json`, require the signed version to equal the release version, and write `latest.json` pointing at this tag's archive. The `build` command removes the updater key from its own environment before running anything, so only the signing command receives it.
6. Create the DMG from the stapled app and Applications shortcut. Sign it, notarize it independently, staple and validate its ticket. Assess app and DMG with Gatekeeper.
7. Mount the DMG read-only, verify the actual packaged app, its ticket and matching executable, then detach it.
8. Write `manifest.json` and `SHA256SUMS`. Only the installer, an unversioned copy of it named `Metis_aarch64.dmg` (byte-identical to the checksummed installer, so not listed again in `SHA256SUMS`), the updater archive, its `.sig`, `latest.json` and these two provenance files are attached to the validated draft. The draft step re-verifies checksums, the updater signature and the metadata before uploading. No source maps, credentials or diagnostic archives are attached.

Both uploads retain the existing crash-reporting opt-in. Sentry releases include source/version metadata so each executable can resolve against its own uploaded symbols. See [Sentry setup](sentry-setup.md).

## Signed updates

Installed copies check `https://metisapp.com.br/updates/stable/latest.json` about three seconds after launch and from the build label or menu. Vercel answers with a temporary redirect to `https://github.com/hdoria/metis/releases/latest/download/latest.json`, which GitHub resolves to the newest published, non-prerelease release. Drafts are invisible to this path, so publishing a release is the act that ships an update. The repository must stay public for this path to resolve: while it was private, the endpoint returned 404 to installed copies, automatic checks stayed silent and only a manual check reported the failure.

The updater verifies every download against the public key compiled into the app before installing it. The release version is bound into each signature, but `tauri-plugin-updater` 2.10 does not yet enforce that binding on the client, so control of `latest.json` (Vercel project or GitHub releases) remains part of the trust boundary. Only the main window checks for, offers and installs updates; automatic checks wait for settings to load and never interrupt a manual check, an offered update or a pending restart. The private key at `~/.config/metis/signing/updater.key` and its password are irreplaceable: if either is lost, existing installations can never accept another update. Keep both in the password manager in addition to the GitHub secrets. Never commit them, paste them in chat or rotate the public key without a release that still verifies with the old key.

Linux, Windows and Intel macOS builds are not produced by this workflow. Their update checks stop before any network request and the app reports that automatic updates are not configured for that build.

## Failure handling

A failed phase stops the pipeline. A notarization timeout does not cancel Apple's processing; preserve the submission ID and consult its status/log before resubmitting. Existing output directories intentionally block an accidental new build into a partially completed release. Preserve or remove only that build's generated output before an explicit retry.

Inspect the workflow's failed phase first. Re-enter missing/expired credentials through the private helper or GitHub secret settings. Never bypass signing, notarization, ticket validation or quality CI to obtain a draft. The draft's manifest identifies the exact source and installer checksum. Shipping the continued tldraw license is still pending; the next release should carry it.

References: [Tauri macOS signing](https://v2.tauri.app/distribute/sign/macos/), [Apple notarization](https://developer.apple.com/documentation/security/customizing-the-notarization-workflow), [Sentry CLI source maps](https://cli.sentry.dev/commands/sourcemap/), [GitHub draft visibility](https://docs.github.com/en/rest/releases/releases#list-releases).
