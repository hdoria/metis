# Releases and updates

Generated from `site/reference/release-channels.md` for the docs route `/reference/release-channels`.

# Releases and updates

Versions are plain SemVer, starting at `v0.1.0`. The tag has to match `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`, so a build never claims a version its source does not carry.

## What the release pipeline produces

One target: Apple Silicon macOS 11 or later. The build is signed, notarized and stapled, and the disk image is verified after being mounted. It lands on a **draft** GitHub release together with a signed updater archive, its signature, `latest.json`, a manifest and `SHA256SUMS`.

Drafts are invisible to the update endpoint. Publishing the release is the act that ships an update, which is exactly the point: a build can be finished and verified without anyone's app moving.

Linux, Windows and Intel macOS builds are not produced by that pipeline, so they get no automatic updates. Their update check stops before any network request and the app says **Automatic updates are not configured for this build.** A Linux install from a system package reports that the package manager owns the upgrade.

## How an installed copy checks

The app asks `https://metisapp.com.br/updates/stable/latest.json` three seconds after launch, and again whenever you click the build label in the status bar or run **Check for Updates** from the command palette. That URL redirects to the newest published, non-prerelease GitHub release. Until a release is published it answers 404: automatic checks stay quiet about it, a manual check tells you it failed.

Every download is verified against the public key compiled into the app before it is installed. A file that does not match that key is not installed, whatever the server says. Only the main window checks, offers and installs; background checks never interrupt a manual check or a restart you already agreed to.

Turn the background check off in Settings with **Check for updates automatically**.

## The channel setting

Settings has a **Release channel** option, **Stable** or **Alpha**. Stable is the path described above. Alpha currently receives the same releases as Stable, because a separate alpha feed is not published yet. Leave it on **Stable**.

## Public downloads

There is no public download yet. The whiteboard uses tldraw under an evaluation license, and binary distribution waits on a continued license. Draft release assets are visible only to people with write access on [the repository](https://github.com/hdoria/metis).

Mobile over-the-air updates are off unless an Expo project of our own is configured, and the mobile build reports that plainly.