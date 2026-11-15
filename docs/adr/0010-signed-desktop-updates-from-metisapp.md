---
status: accepted
date: 2026-11-14
---

# 0010. Signed desktop updates from metisapp.com.br

## Context

A desktop app without updates ages badly: people stay on old builds with old bugs. An updater that installs whatever a URL serves is worse, because whoever controls that URL controls every install.

I wanted automatic updates that verify what they install, with an endpoint on a domain I own and the binaries on GitHub releases.

## Decision

Desktop builds use the Tauri updater with signed archives.

- The public key is compiled into the app from `src-tauri/tauri.conf.json`. Every download is verified against it before install.
- Installed copies check `https://metisapp.com.br/updates/<channel>/latest.json` (`RELEASES_BASE_URL` in `src-tauri/src/app_updater.rs`). The stable channel is `stable`; there is also `alpha`.
- Vercel answers that URL with a redirect to `latest.json` on the newest published GitHub release of `hdoria/metis`. Drafts are invisible to it, so publishing a release is what ships an update.
- The check runs about three seconds after launch and from the menu, only in the main window.

The private signing key and its password live outside the repository and in GitHub secrets for the release pipeline. Details are in [docs/macos-release.md](../macos-release.md#signed-updates).

## Consequences

What it costs:

- Losing the private key or its password means existing installs can never accept another update. There is no recovery.
- `tauri-plugin-updater` 2.10 does not enforce the version bound into each signature on the client, so whoever controls `latest.json` (the Vercel project or the GitHub releases) is still inside the trust boundary.
- Only Apple Silicon macOS builds come out of the release pipeline today. Linux, Windows and Intel macOS builds report that updates are not configured.

What it makes easy:

- Shipping a fix is publishing a GitHub release. No server deploy, no app store review.
- The update URL is mine, so I can move where binaries live without breaking installed copies.
