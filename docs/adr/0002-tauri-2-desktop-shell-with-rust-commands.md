---
status: accepted
date: 2026-11-14
---

# 0002. Tauri 2 desktop shell with Rust commands

## Context

The desktop app needs fast file access, a file watcher, git, and a native window on macOS, with Linux and Windows possible later. The UI needs a rich editor, and the editor I wanted is a web component.

I wanted one UI codebase and a native layer that is small, typed and close to the file system.

## Decision

The desktop app is Tauri 2. The UI is React 19 and TypeScript, built with Vite, in `src/`. The native side is Rust in `src-tauri/src/`, and the UI calls it through Tauri commands registered in `src-tauri/src/lib.rs` (a little over a hundred handlers, grouped under `src-tauri/src/commands/`).

The UI never calls `invoke` directly from components. It goes through a `VaultBackend` built in `src/lib/vaultBackend/index.ts`:

- `createTauriVaultBackend` talks to the Rust commands on desktop.
- `createMockVaultBackend` serves mock data, or the dev vault API, when the UI runs in a plain browser.
- The web build swaps in a remote backend (see [0009](0009-web-build-talks-to-a-remote-vault-server.md)).

Vault parsing, frontmatter, views, rename transactions and git all live in Rust. The UI asks for entries and sends edits.

## Consequences

What it costs:

- Two languages and two toolchains. A feature that touches the vault usually means a Rust command, a TypeScript type and a mock handler, and the three can drift.
- Rust builds are slow compared to a Vite reload, so native changes have a longer loop.
- The UI runs in the system WebView, which differs between platforms. What renders in WebKit on macOS has to be checked again elsewhere.

What it makes easy:

- File I/O, watching and git run natively, off the UI thread, with types on both ends of the boundary.
- `pnpm dev` runs the whole UI in a browser against the mock backend, which is how most UI work and the Playwright tests happen.
- The same React code is the base for the web build, because the backend seam hides where the vault is.
