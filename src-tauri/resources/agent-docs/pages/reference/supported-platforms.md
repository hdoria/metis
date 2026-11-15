# Platforms

Generated from `site/reference/supported-platforms.md` for the docs route `/reference/supported-platforms`.

# Platforms

Four targets live in this repository, and they are not at the same level of finish.

| Target | Where it lives | State |
| --- | --- | --- |
| Desktop app (Tauri 2) | `src-tauri/` with the React shell in `src/` | macOS, Windows and Linux build from source. Only Apple Silicon macOS 11 or later has a release pipeline. |
| Mobile app (Expo) | `apps/mobile/` | iOS and Android build from source with the native SDKs. No public TestFlight or Play listing. |
| Web shell | `apps/web/` | Static build of the same React shell, no Tauri runtime. `pnpm build:web`, then `pnpm preview:web`. |
| Vault server | `apps/server/` | Hosts one vault as a Git working clone for the web shell. Node 22.14 or newer, plus `git` on the `PATH`. |

## Desktop

Building the desktop app needs the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your system: a Rust toolchain plus the platform webview and build tools.

Signed and notarized builds exist for Apple Silicon macOS only, and those are the builds that get automatic updates. A Windows, Linux or Intel macOS build runs, but its update check stops before any network request. See [Releases and updates](release-channels.md).

A vault is a folder of Markdown files, so the same vault opens on any of these targets. What differs is which features the host can offer: Git operations, the local AI agent and native windows exist on desktop, and the web shell depends on the server for file access.

## Mobile

The mobile app reads a vault from the device filesystem or from a linked folder, and syncs through GitHub. Over-the-air updates stay off unless a Métis-owned Expo project is configured, and the app says so in its update screen.

Run it with `pnpm mobile:start`, or `pnpm mobile:ios` for a simulator.

## Reporting a platform problem

Start from **Copy Diagnostics** in the **Contribute** dialog ([Contributing](contribute.md)); it fills in the build and platform for you. Add what it cannot know: Intel or Apple Silicon if you built it yourself, whether the vault is a plain folder, a Git repo or a linked mobile folder, and the steps that trigger the problem.