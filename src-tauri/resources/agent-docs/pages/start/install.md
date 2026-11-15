# Install Métis

Generated from `site/start/install.md` for the docs route `/start/install`.

# Install Métis

There is no public download yet. The whiteboard runs on tldraw under an evaluation license, and binary distribution waits on a continued one. Until that is sorted, the only installers are draft release assets on [the repository](https://github.com/hdoria/metis/releases), visible to people with write access.

The release pipeline builds one target: a signed, notarized Apple Silicon app for macOS 11 or later. [Releases and updates](/reference/release-channels) covers what lands on a draft and how an installed copy checks for a new one.

## Build it yourself

You need Node, pnpm, a Rust toolchain (`src-tauri/Cargo.toml` asks for 1.77.2 or newer) and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your system.

```sh
git clone https://github.com/hdoria/metis.git
cd metis
pnpm install --frozen-lockfile
pnpm tauri dev
```

`pnpm tauri dev` builds the native shell and points it at your real filesystem. `pnpm dev` serves the same React UI in a browser against a mock backend instead, which is quicker for working on the interface and no use at all for checking Git, file dialogs or anything else the desktop host owns.

Windows, Linux and Intel macOS compile from source. They get no signed build and no automatic updates, which [Platforms](/reference/supported-platforms) spells out per target.

## Then what

The app opens on a welcome screen and asks which folder to work in. [First launch](/start/first-launch) covers that choice and what Métis writes where.