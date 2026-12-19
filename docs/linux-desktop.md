# Linux and Windows desktop builds

The [desktop compatibility workflow](../.github/workflows/desktop-platforms.yml) builds the x86-64 AppImage, Debian package and RPM on Ubuntu 22.04, and the x86-64 Windows installer on Windows Server 2025. Linux validation checks package contents, desktop entries and the AppImage host-library exclusions. Windows validation checks the installer executable. Linux package managers use the ASCII identifier `metis`, while the desktop launcher displays Métis. Download the installers from a successful workflow run's artifacts while signed in to GitHub. Installer artifacts are kept for up to 90 days. If a run's artifacts have expired, build from source or start a new workflow run.

The workflow uploads unsigned test builds and does not create a GitHub release or change the macOS update feed. Use **Run workflow → Enable Alpha features** to build an Alpha edition. The Alpha marker is compiled into the build identifier independently of the release channel picked in Settings.

## Linux from source

Install [the Tauri Linux prerequisites](https://v2.tauri.app/start/prerequisites/#linux), then run:

```sh
pnpm install --frozen-lockfile
pnpm tauri dev
```

Build the installers with `pnpm tauri build --bundles appimage,deb,rpm`. For AppImage builds, set `LINUXDEPLOY_EXCLUDED_LIBRARIES` to the output of `node scripts/appimage-launcher-tools.mjs print-linuxdeploy-exclusions`. Build on the oldest supported Linux distribution with WebKitGTK 4.1 to keep the glibc requirement compatible. The native text clipboard fallback uses `wl-clipboard` on Wayland or `xclip` or `xsel` on X11.

## Native render checks

`pnpm perf:linux` builds the desktop renderer and measures typing and scrolling through real X11 events with WebKitGTK. It requires Xvfb, D-Bus, xdotool, WebKitWebDriver, desktop-file-utils, xdg-utils and `cargo install tauri-driver --locked --version 2.0.6`. The run creates temporary vaults and config directories. It measures CPU painting at 1920×1080 and 1000×700, including a long note and five sizes or language settings for code blocks.

```sh
pnpm perf:linux:test
pnpm perf:linux --launch small
node scripts/linux-render-perf.mjs --binary /path/to/metis --baseline-dir /path/to/builds
```

Each paired attempt measures the candidate and a passing build from main back to back. A change must exceed both the ratio threshold of 1.25 and the minimum difference of 8 ms in every paired attempt to fail the comparison. Absolute budgets use the fastest measurement for each metric. The first run has only the absolute budgets because the cache has no previous build. Reports and screenshots go in `test-results/linux-render-perf/`. The Xvfb run uses software rendering. Wayland, hardware acceleration and fractional scaling require a Linux session with those capabilities.

The desktop workflow also runs the palette and new-note title browser smokes under CPU load. Each run starts its own local Vite server, and every test must pass on its first attempt.
