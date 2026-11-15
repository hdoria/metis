# Getting started

Your first hour with the Métis code: get it running, change something, prove it still works. When you want the why behind the layout, read [ARCHITECTURE.md](ARCHITECTURE.md).

## What you need

| Tool | Version | Where it is pinned |
|---|---|---|
| Node.js | 26 | `.github/workflows/ci.yml` (`node-version: '26'`). The server alone needs 22.14 or newer. |
| pnpm | 10.33.0 | `packageManager` in `package.json`. Run `corepack enable` and Node picks it up. |
| Rust | 1.100.0 | The macOS release workflow. `Cargo.toml` declares `rust-version = "1.77.2"` as the floor. |
| git | any recent | Métis shells out to it for sync and history. |

There is no `.nvmrc` and no `rust-toolchain` file, so nothing switches versions for you. Install Rust with rustup and keep it current.

Platform extras:

- **macOS**: Xcode Command Line Tools for the desktop app, full Xcode and a simulator for the iOS app.
- **Linux and Windows**: the system libraries Tauri 2 lists in its prerequisites (WebKitGTK on Linux, WebView2 on Windows).

You only need Rust for the desktop shell. UI, web, server and MCP work runs on Node alone.

## Install

```bash
git clone https://github.com/hdoria/metis.git
cd metis
corepack enable
pnpm install
```

The workspace covers `apps/*`, `packages/*`, `mcp-server` and `site/landing` (`pnpm-workspace.yaml`). A few editor packages are patched from `patches/`; pnpm applies those during install. Leave them alone unless you are fixing the patch itself.

## Run it

### The UI in a browser (start here)

```bash
pnpm dev
```

Vite serves the app on `http://localhost:5202`. Without Tauri, the UI falls back to the mock backend in `src/mock-tauri/`, and the dev plugin in `scripts/vault-api-plugin.ts` serves `/api/vault/*` from `demo-vault-v2/`. The vault shows up as "Getting Started".

That vault is Sumi Advocacia, a small law firm in Pinheiros, São Paulo. It has people (Helena Sumi, Rafael Okada, Caio Mendes), client matters like the Padaria Aurora labor defense and the Lins estate, procedures such as Weekly deadline review, and the type notes under `type/`. It is enough to exercise relationships, views, wikilinks and search.

This mode is fast. It does not run Rust, so anything that depends on a native command (git, the file watcher, agents, PDF export) is mocked or missing.

### The desktop app

```bash
pnpm tauri dev
```

`pnpm tauri` goes through `scripts/tauri-cli.mjs`. For `dev` it adds `--config src-tauri/tauri.dev.conf.json` and sets `METIS_APP_CONFIG_NAMESPACE=io.github.hdoria.metis.dev`. You get an app called "Métis Dev" with its own settings, so it never touches the config of an installed Métis. Tauri starts `pnpm dev` itself; do not run both.

The first build compiles the whole Rust crate and takes a while. Later runs only rebuild what changed.

In dev, the default vault is the real `demo-vault-v2/` folder in this repository. Edits you make in the app land in tracked files. Run `git status` before you commit and drop what you did not mean to change.

To test with your own notes, use a copy. Never point a dev build at a vault you care about.

### The web build and the server

```bash
pnpm build:web
pnpm preview:web
```

That builds `apps/web/dist` and serves it on `127.0.0.1:4173`. On its own it runs on mock data. To try it against a real server with a throwaway vault:

```bash
pnpm server:seed /tmp/test-vault.git
METIS_SERVER_TOKEN=local-dev-token-0123456789 \
  METIS_VAULT_REMOTE_URL=/tmp/test-vault.git \
  METIS_SERVER_DATA_DIR=/tmp/metis-data \
  pnpm run server
```

Use `pnpm run server`, with `run`. Bare `pnpm server` is a pnpm built-in. The server listens on `127.0.0.1:8787`. Every variable is documented in `apps/server/README.md`.

### Mobile

```bash
MOBILE_DEV_VAULT_PATH="$PWD/demo-vault-v2" pnpm mobile:dev-vault   # terminal 1
pnpm mobile:start                                                  # terminal 2
```

`mobile:dev-vault` serves the vault to the app on port 8765 (override with `MOBILE_DEV_VAULT_PORT`). It refuses to start without a path. `mobile:start` runs `expo start`; use `pnpm mobile:ios` for a native iOS build in the simulator.

Mobile OTA updates and analytics stay off unless Métis-owned configuration is supplied. You do not need either for development.

## Check your work

Run these before you push. CI runs most of them too, but finding out locally is cheaper.

| Command | What it checks |
|---|---|
| `pnpm lint` | ESLint over the repo, zero warnings allowed |
| `pnpm l10n:validate` | The locale catalogs in `src/lib/locales/` |
| `pnpm build` | `tsc -b` across the workspace, then the Vite build |
| `pnpm test` | Vitest for `src/`, Node tests for scripts, web config, server and the dev mock |
| `pnpm test:watch` | Vitest in watch mode while you work |
| `pnpm test:server` | Only the server tests, with coverage thresholds |
| `pnpm playwright:smoke` | The smoke suite in `tests/smoke/` against a local Vite server |
| `pnpm playwright:web` | The web bundle in Chromium, WebKit and iPhone and iPad emulation (build first) |

For one file, pass it to Vitest: `pnpm vitest run src/hooks/useAutoSync.test.ts`.

Playwright needs its browsers once: `pnpm exec playwright install`.

Rust has its own tests and they are not part of `pnpm test`:

```bash
cd src-tauri
cargo test
cargo clippy
```

Mobile has its own set, too:

```bash
pnpm mobile:lint
pnpm mobile:typecheck
pnpm mobile:test
```

Run the ones that match what you touched. A UI change needs lint, build and the relevant Vitest files. Editor or save changes also need `pnpm playwright:smoke`, because those bugs show up only with real typing. Rust changes need `cargo test`. Mobile changes need the three mobile commands. When a check cannot run on your machine (no simulator, wrong OS), write which one in the pull request.

Before your first push, run `pnpm codescene:setup`. It installs the CodeScene pre-push check described in [codescene.md](codescene.md). What GitHub Actions runs after the push is listed in [ci.md](ci.md).

## Where to start reading

Pick by what you want to change.

**A screen or a button.** Start at `src/App.tsx`, then find the component in `src/components/`. State and side effects live in `src/hooks/`. Strings come from the locale catalogs in `src/lib/locales/`; add keys there and keep placeholders intact.

**How notes are read and written.** `src/lib/vaultBackend/index.ts` shows how the UI picks Tauri, remote or mock. Then follow a command into `src-tauri/src/commands/vault/` and on to `src-tauri/src/vault/`.

**The editor.** `src/utils/richEditorMarkdown.ts` is the Markdown serializer. `packages/markdown-yjs/` holds parsing, patching and merge for live documents.

**Sync.** `src/hooks/useAutoSync.ts` on the UI side, `src-tauri/src/git/` on the native side.

**Agents.** `mcp-server/index.js` for the MCP tools, `src-tauri/src/mcp.rs` for how the desktop starts the bridge and registers the server, `src-tauri/src/ai_agents.rs` for the in-app agent panel.

**Mobile.** `apps/mobile/App.tsx`, then `apps/mobile/src/workspace/` for vault access and git.

A good first change: find a smoke test in `tests/smoke/` for a flow you use, like `quick-open-create-note.spec.ts`, read it, and follow its selectors back into the components. You learn the UI and the test setup at the same time.

## Ground rules

- Test with disposable vaults only. `demo-vault-v2/` or a copy of it is fine; your own notes are not.
- Display text says Métis. Identifiers, paths and package names say `metis`.
- Commits follow Conventional Commits: `fix(editor): keep blank line after callout`.
- Never commit keys or tokens. The updater signing key and the Sentry auth token live outside the repository.
- Desktop release work starts at [macos-release.md](macos-release.md). Instrumented builds start at [sentry-setup.md](sentry-setup.md).
