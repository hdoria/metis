# How Métis is built

Métis keeps your notes as Markdown files in a folder you own. The desktop shell, the index, search, sync and the agent tools all work on that folder, and whatever they keep about your notes can be rebuilt from the files. Setup and day-to-day commands are in [GETTING-STARTED.md](GETTING-STARTED.md).

## Repository map

| Path | What lives there |
|---|---|
| `src/` | The React 19 + TypeScript UI. One codebase for the desktop window and the web build. |
| `src-tauri/` | The Tauri 2 shell and every native capability, in Rust (crate `metis`, lib `metis_lib`). |
| `packages/vault-index/` | `@metis/vault-index`: turns note files and frontmatter into `VaultEntry` objects, in Node or the browser. |
| `packages/markdown-yjs/` | Markdown to BlockNote blocks and back, Yjs patching, three-way line merge. |
| `packages/protocol/` | Wire constants and types shared by the collaboration client and server. |
| `packages/collab-client/` | The browser side of the remote: `remoteVaultBackend`, the Yjs provider, presence. |
| `mcp-server/` | The Node MCP server that AI agents talk to, plus the WebSocket bridge to the UI. |
| `apps/web/` | Build and test configuration for the static web target. It builds `src/` directly. |
| `apps/server/` | The Métis remote: one vault as a git working clone behind an HTTP and WebSocket API. |
| `apps/mobile/` | The Expo (React Native) app for iPhone and iPad. |
| `demo-vault-v2/` | The Sumi Advocacia sample vault used in dev mode and tests. |
| `scripts/` | Build, release, benchmark and dev-server helpers. |
| `site/` | The VitePress docs site and the landing page. |

## The process model

On the desktop, Métis is three cooperating processes.

```mermaid
flowchart LR
  UI[React UI in the webview] -- invoke --> Rust[Tauri core, Rust commands]
  Rust -- events --> UI
  Rust --> Vault[(Vault folder on disk)]
  Rust --> Cache[(~/.metis/cache)]
  Rust --> Git[git CLI]
  Rust -- spawns --> Bridge[ws-bridge.js on 9730 and 9731]
  Agent[AI agent CLI] -- stdio --> MCP[mcp-server/index.js]
  MCP --> Vault
  MCP -- UI actions --> Bridge
  Bridge -- broadcasts --> UI
```

**The webview** runs the React app from `src/main.tsx`. It never touches the file system directly. Every read and write goes through `invoke` to a Rust command. `App.tsx` only picks the AI workspace window or `MainApp` (`src/components/main-app/MainApp.tsx`), which builds the main window from ordered stage hooks in `src/hooks/main-app/`, each extending one shared context.

**The Rust core** (`src-tauri/src/lib.rs`) registers a little over a hundred commands in one `generate_handler!` list. They live in `src-tauri/src/commands/`, grouped by concern: `vault/` (scan, files, frontmatter, rename, attachments, views), `git.rs`, `ai.rs`, `sheet.rs`, `pdf_export.rs`, `system.rs` and a few more. The commands are thin. The real logic sits in modules like `vault/`, `git/`, `search.rs` and `settings.rs`, which is also where the Rust tests are.

**The Node side** is two scripts from `mcp-server/`. Rust starts `ws-bridge.js` when a vault opens (`mcp::spawn_ws_bridge_with_paths` in `desktop_runtime.rs`). AI agents start `index.js` themselves over stdio, once they have it configured. More on that under [MCP and agents](#mcp-and-agents).

With Tauri, the parts that must not lose data run in Rust: file writes, renames that rewrite links, git. The cost is two languages and a boundary in the middle. Most bugs that cross that boundary are serialization mismatches, so the TypeScript types in `src/types.ts` follow the Rust structs closely, and a renamed field needs both sides.

### One UI, three backends

The UI code does not know whether it runs in Tauri. It talks to a `VaultBackend` (`src/lib/vaultBackend/`), and `createVaultBackend` picks one at startup:

1. **Tauri**: `invoke` against the Rust commands. The desktop path.
2. **Remote**: when `METIS_REMOTE_URL` and `METIS_REMOTE_TOKEN` are set on `window`, the web build talks to a Métis server through `packages/collab-client`.
3. **Mock**: in a plain browser, `src/mock-tauri/` answers the same commands. In local dev, the Vite plugin in `scripts/vault-api-plugin.ts` serves `/api/vault/*` from `demo-vault-v2/`, so the mock reads and writes real files.

The mock backend is why most UI work never needs `pnpm tauri dev`. It is also a liability: a command that exists in Rust and not in the mock works on desktop and fails in the browser, so a new command needs both.

## The vault on disk

A vault is a folder. Notes are `.md` files with optional YAML frontmatter. Métis adds conventions on top and stores nothing it cannot rebuild from the files.

- **Types** are notes too. `type/person.md`, `type/project.md` and friends carry `type: Type` in their frontmatter. A note becomes a person by having `type: Person`.
- **Relationships** are frontmatter properties whose values are wikilinks. A procedure like Weekly deadline review could carry `owner: "[[person-caio-mendes]]"`. Backlinks are computed, never stored.
- **Views** (saved filters and sorts) live under `views/`.
- **Layouts** (List, Kanban or Calendar for a type, folder or built-in list) live under `layouts/`. Saved views keep theirs in their own file.
- **Attachments** go in `attachments/`.
- **Titles** come from the first H1 in the body, then a frontmatter `title`, then the filename (`extract_title` in `vault/parsing.rs`). The filename is the note's identity: `vault/title_sync.rs` rewrites a stale frontmatter `title` to match it. Renaming a note goes through `vault/rename_transaction.rs`, which moves the file and rewrites every wikilink that pointed at it in one pass.
- **Deletes** go through `vault/trash.rs`.

Path handling is strict. Every command that takes a note path checks that it resolves inside the active vault (`commands/vault/boundary.rs`, `vault/path_identity.rs`), and there are tests that try traversal outside it.

### The cache, outside the vault

Scanning a big vault means reading every file and asking git for created and modified dates. That is slow, so Rust keeps a cache per vault in `~/.metis/cache/<hash>.json`, where the hash comes from the normalized vault path (`vault/cache.rs`). Set `METIS_CACHE_DIR` to move it; the tests do.

The cache holds the list of `VaultEntry` records plus the git commit it was built at. On open, Métis asks git which files changed between that commit and HEAD (`git diff --name-only`) and re-parses only those. A warm open does not read the full git date history at all; a test panics if it tries.

I keep the cache out of the vault on purpose. A cache file inside the vault ends up committed, synced to every device and fought over in merges. Outside, it is disposable. Delete the folder and the next open rebuilds it.

### Watching for outside changes

Your vault gets edited by other things: a text editor, `git pull` in a terminal, an AI agent. `vault_watcher.rs` uses the `notify` crate to watch the folder and emits events to the UI, which refreshes the affected entries. The MCP `refresh_vault` tool triggers the same rescan from an agent.

## Colors and the desktop workspace

Raw colors live in one file, `src/styles/palette.css`: warm grays and a 50 to 950 scale per hue. `src/index.css` maps semantic roles (`--surface-sidebar`, `--accent-blue`, `--state-selected`) onto those steps for each theme, and components use the roles. `pnpm lint:colors`, part of `pnpm lint`, fails on raw hex, `color-mix()` and Tailwind opacity tints outside a short allowlist ([ADR 0307](adr/0307-palette-scales-and-semantic-color-roles.md)).

Two Métis choices sit on top, from [ADR 0017](adr/0017-metis-adopts-the-upstream-color-system-on-pine.md). The brand pine fills the `--blue-*` slots, so `--accent-blue` means pine, not blue. Real blue is `--azure-*`, and a Type or highlight colored "blue" uses it (`ACCENT_COLORS.blue` in `src/utils/typeColors.ts`), so blue Types stay distinct from green ones. The light sidebar is ivory. Everything else in `index.css` matches upstream, which keeps ports from Tolaria cheap.

The desktop workspace has three panel levels ([ADR 0313](adr/0313-desktop-panel-altitude.md)). The lowest is chrome (sidebar, docked AI panel): frosted glass on macOS, a solid surface elsewhere (ivory in light mode, warm gray in dark) or when reduced transparency is on. Next come the note list and Properties, then the editor on top. `useNativeWindowTheme` (`src/hooks/useNativeWindowTheme.ts`) gives the native window the app's theme, so the glass does not follow the system appearance. Sidebar header and footer controls are in `src/components/sidebar/SidebarChrome.tsx`, and `AppWorkspacePanes.tsx` and `AppWorkspaceChrome.tsx` lay the panes out. Docked panes move a few pixels in and out over about 120 ms, and reduced motion gets the immediate layout ([ADR 0314](adr/0314-desktop-workspace-motion.md), still proposed).

Scrollbars are hidden app-wide by default; the note editor keeps a thin one. Settings > Appearance > Always show scrollbars (`always_show_scrollbars`) sets `data-always-show-scrollbars` on `<html>`, and rules in `src/index.css` give every scroll area that draggable scrollbar. `src/lib/scrollbarVisibility.ts` and `src/lib/scrollbarPaintWatcher.ts` rebuild scroll containers so WebKit repaints them after the setting, the theme or the layout changes ([ADR 0322](adr/0322-always-show-scrollbars-setting.md)).

Settings > Appearance > Editor font and Editor font size (`editor_font_family`, `editor_font_size`) set `--editor-user-font-family` and `--editor-font-scale` on `<html>` through `useEditorTypography`. `useEditorTheme` wraps the `theme.json` font family and every editor font size around those two properties, so the rich editor scales as one while whole-app zoom stays on top ([ADR 0324](adr/0324-editor-font-and-size-settings.md)).

Settings > Appearance > Tab indent width (`editor_tab_indent_width`) is installation-local and accepts 2, 4 (default) or 8 spaces. Rich prose and code blocks read the live value for Tab and Shift+Tab, and the raw CodeMirror editor reconfigures its indentation when the preference changes. List indentation stays structural, so existing note indentation is never rewritten.

## Indexing and search

There are two indexers, and that is deliberate.

- **Rust** (`src-tauri/src/vault/parsing.rs`, `frontmatter.rs`, `entry.rs`) builds `VaultEntry` records on the desktop, where speed and the cache matter most.
- **TypeScript** (`packages/vault-index`) builds the same shape for the web build, the server and tests, where there is no Rust.

Keeping both means two implementations of one contract, and they will drift unless something stops them. `src-tauri/tests/web_desktop_parity.rs` replays the edits that `apps/server/test/desktopParity.test.ts` makes through the web client, runs them through the desktop's own code, and requires the same bytes. The desktop scan after each step is the `entries.json` golden that the web index is checked against.

Full-text search on the desktop is `search.rs`. It walks the Markdown files (optionally skipping gitignored ones), scores matches with a title bonus, builds snippets with correct multibyte boundaries, sorts by score and truncates to the requested limit. There is no persistent full-text index on the desktop. For vaults of a few thousand notes, a fresh scan is fast enough and never goes stale. The server keeps its own entry and search indexes, and can snapshot them to R2 so a fresh container does not reread every note.

The in-app quick open and lists filter the entries already in memory, so they do not hit Rust at all.

## The editor and the Markdown round-trip

The editor is BlockNote (on Tiptap and ProseMirror), with several patched packages listed in `pnpm-workspace.yaml`. There is also a raw mode that edits the Markdown text directly.

The hard problem is fidelity. You open a note, change one word, save, and the file must differ by that word only. Rich editors want to normalize everything: list markers, blank lines, table padding, escaped characters. Métis fights that in a few places:

- `src/utils/richEditorMarkdown.ts` is the serializer pipeline. It pre-processes Markdown that BlockNote cannot represent natively (callouts, highlights, linked code, durable blocks like math and HTML) and reinjects it on the way out.
- `src/utils/blockNoteDirectMarkdown.ts` and `compact-markdown.ts` keep the output close to what a person would type.
- `packages/markdown-yjs/src/sourcePreserve.ts` keeps lines you did not touch byte-identical to the original file.
- Table column alignment is kept in the GFM separator row (`:---`, `:---:`, `---:`). BlockNote's parser and the direct serializer drop those markers, so `src/utils/markdownTableAlignment.ts` reads them on the way in and `src/utils/blockNoteDirectTableMarkdown.ts` writes them back. The column handle menu (`MetisTableHandles.tsx`) aligns a column or moves it left or right ([ADR 0323](adr/0323-desktop-table-column-alignment-and-moves.md)).

Wikilinks (`[[project-lins-estate]]`) are parsed in `src/utils/wikilinks.ts`. Cmd-click follows them and keeps navigation history.

Saves are explicit commands. The UI sends the full Markdown to `save_note_content`, Rust validates the path and writes the file. Autosave debounces typing, and switching notes flushes the pending save first. Both paths have smoke tests in `tests/smoke/`: `save-before-note-switch` checks that a pending edit is written before the next note opens, and `autosave-low-end-typing` checks that autosave waits for idle typing and keeps only the latest draft.

### Where Yjs comes in

On the desktop with a local vault, the file is the source of truth and there is no Yjs document. Yjs appears when a note is shared through a Métis server and several people edit it live.

In that case the note is a Yjs document in the `metis.blocknote/1` format with three shared types, named in `packages/protocol`: the body as the BlockNote fragment `blocks`, the frontmatter as the text `frontmatter`, and a `meta` map with the format, the file revision last reconciled and any conflict copy. [ADR 0005](adr/0005-blocknote-editor-with-a-yjs-markdown-codec.md) has the reasoning. The server writes the document back to the Markdown file on a cadence: 5 seconds after the last edit, or at most 60 seconds after the first unwritten one. When a git commit arrives with a different version of the file, `reconcile.ts` and `lineMerge.ts` merge it into the live document, or fork a conflict copy when the lines overlap.

The web raw editor writes through `src/lib/liveNoteMarkdown.ts`, which patches only the blocks that changed, in one transaction, so the server sees it as any other edit.

## Git sync

Every vault can be a git repository, and I recommend it. History, diffs, "what did I change this week" and sync between machines all come from git, so Métis does not invent its own.

The desktop shells out to the system `git` (`src-tauri/src/git/command.rs`). That way it uses your SSH keys, credential helpers and config without Métis ever storing a credential. Unattended commands run with `GIT_TERMINAL_PROMPT=0`, so a background pull cannot hang waiting for a password.

What exists today, by command in `commands/git.rs`:

- `git_commit`, `git_pull`, `git_push` and `git_remote_status`.
- Per-file history and diffs: `get_file_history`, `get_file_diff`, `get_file_diff_at_commit`, `git_discard_file`.
- Conflicts: `get_conflict_files`, `get_conflict_mode`, `git_resolve_conflict`, `git_commit_conflict_resolution`.
- `get_vault_pulse`, the recent activity feed.
- `init_git_repo`, plus clone and connect flows in `git_clone.rs` and `git_connect.rs`.

`src/hooks/useAutoSync.ts` drives sync from the UI. It pulls on an interval (`auto_pull_interval_minutes` in settings), refreshes the vault when something came in, and shows conflicts to you for a decision. When a pull lands while a note is open, the editor reloads it; that path has its own smoke test.

The cost of using the system git is that Métis depends on it being installed and configured. I accept that: a vault worth syncing is worth a working git.

## MCP and agents

Two pieces connect an agent to a vault: a server it talks to, and a registration step that tells the agent where that server is.

### The MCP server

`mcp-server/index.js` is a stdio MCP server built on `@modelcontextprotocol/sdk`. Its tools:

| Tool | What it does |
|---|---|
| `search_notes` | Full-text search across notes |
| `get_vault_context` | Vault overview: types, note count, folders |
| `get_note` | Parsed frontmatter and body of one note |
| `create_note` | Creates a note; never overwrites an existing file |
| `update_note` | Replaces a note's content, with an optional conflict guard |
| `append_to_note` | Appends Markdown to a note's body |
| `open_note` | Asks the Métis window to open a note in a tab |
| `highlight_editor` | Flashes a part of the UI so you see what the agent means |
| `refresh_vault` | Triggers a rescan so new files show up |
| `list_vaults`, `attach_vault`, `clone_vault` | Vault lifecycle (`vault-lifecycle.js`) |

The UI tools (`open_note`, `highlight_editor`) do not reach the window directly. The MCP server connects as a client to the bridge on port 9731, the bridge relays the message, and the React app, also a client, acts on it. Port 9730 is the tool bridge for clients that prefer WebSocket over stdio. Both ports are in the CSP of `tauri.conf.json`.

For release builds, `pnpm bundle-mcp` copies the server into `src-tauri/resources/mcp-server/`, and Tauri ships it as a resource. `mcp.rs` finds it at runtime, from the resource dir or from the repo in dev.

### Registering with agents

Métis writes its MCP entry only when you confirm, through the `register_mcp_tools` command. One confirmation updates every config file it knows (`mcp_config_paths_for_home` in `mcp.rs`): `~/.claude.json`, `~/.claude/mcp.json`, the Antigravity and Cursor configs, the generic `~/.config/mcp/mcp.json`, and OpenCode's `opencode.json` in its own format (`mcp/opencode.rs`). `remove_mcp_tools` takes the entry out of all of them, and `check_mcp_status` reports what is registered. The setup dialog also shows both config snippets for copying by hand.

### Agents inside the app

Métis can also run an agent CLI for you and stream its output into a side panel. `src-tauri/src/ai_agents.rs` knows eight: Claude Code, Codex, Copilot, OpenCode, Pi, Antigravity, Kiro and Hermes. Each has its own `*_cli.rs` and `*_discovery.rs` to find the binary and parse its event stream. The panel runs agents under one of two permission modes (`AiAgentPermissionMode`): **Vault Safe** allows file, search and edit tools, and **Power User** adds local shell commands. The mode is stored per vault, as `ai_agent_permission_mode` in the vault config, so it applies to every agent you run there. Claude Code always gets the Métis MCP server through an inline `--mcp-config`. Vault Safe also passes `--strict-mcp-config`, so only that server loads; Power User omits it, so the user's own Claude MCP servers (and any in the vault's `.mcp.json`) load next to it, which is why Power User is meant for trusted vaults (ADR 0305).

Métis never reads another application's secrets. API keys for model providers that you type into Métis live in Métis's own `ai-provider-secrets.json`.

`pnpm agent-docs` builds the guides that agents read about vault conventions, and they ship in `agent-docs/`.

## Web and server

The web target (`apps/web/`) is the same `src/` built by Vite without Tauri. `pnpm build:web` writes `apps/web/dist`. On its own it runs on mock data. Pointed at a server, it becomes a real client.

The server (`apps/server/`) hosts one vault as a git working clone. The rules that matter:

- Every save is one git commit on the server's disk, answered before the git remote is involved. `RemoteMirror` (`apps/server/src/remoteMirror.ts`) fetches and pushes in the background: a push goes out 2 seconds after the last save, never more than 5 seconds after the first unpushed commit, and a failure is retried with a growing delay up to 30 seconds. On start it pushes any commit a previous run left behind. A replay onto newer remote commits first names the unpushed head in `refs/metis/replay-backup`, so a crash halfway restores those saves on the next start or save ([ADR 0018](adr/0018-server-commits-use-plain-fsync-on-linux.md) covers the matching `fsync` choice). Your desktop and the server meet in the same git repository ([ADR 0309](adr/0309-saves-never-wait-for-the-git-remote.md)).
- A write based on an outdated revision becomes a conflict copy. Nothing is overwritten silently.
- If a background push meets a remote change to the same file, the server keeps its already acknowledged version at the path and saves the remote's version as the conflict copy ([ADR 0310](adr/0310-acknowledged-saves-keep-their-path-in-a-replay.md)).
- Notes have history: `GET /v1/history/<path>` lists a note's checkpoints and `POST /v1/restore` writes one back as a new commit (`apps/server/src/noteHistory.ts`, [ADR 0312](adr/0312-note-history-checkpoints-on-the-remote.md)). The web app shows them in a drawer (`src/components/note-history/`) and computes the diff in the browser.
- Notes can be opened as live Yjs documents on `/v1/collab/docs/<docId>`.
- Every route but `/healthz` needs the bearer token in `METIS_SERVER_TOKEN`. Other people get signed, short-lived access tickets. A ticket for the whole vault can carry `viewer`, `editor` or `owner`; a ticket for a single note carries `viewer` or `editor` only (`apps/server/src/accessTickets.ts`). A ticket whose subject starts with `link:` belongs to the visitors of a public link and must hold exactly one grant on one `.md` note, or it is refused ([ADR 0327](adr/0327-members-guests-and-public-link-visitors.md)).
- It binds to `127.0.0.1:8787` by default and speaks plain HTTP. Put TLS in front of it before exposing it.

Offline, the web app keeps working on what the service worker cached. Note edits and new notes wait in an outbox in IndexedDB, one record per note with its latest Markdown and the revision it was based on, and the sync pill reads "Offline · saved on this device". On reconnect each entry is written with `If-Match` on that revision (`If-None-Match: *` for a new note), so a note that changed on the server meanwhile keeps the server's version and the offline one becomes a conflict copy. Online, a save outside a live document is written at once on the revision the editor loaded, and falls back to the outbox when the server cannot be reached. Renames, deletes, property edits and attachments stay refused offline. All of it lives in `src/lib/offline/` and engages only with a remote server: the desktop never registers the worker and saves through Tauri as before ([ADR 0315](adr/0315-web-offline-edits-outbox.md)).

Sharing needs a hosted front end with a share API (`/api/shares*`); `apps/server` has none, so the sharing surfaces stay hidden without it. With one, the Share dialog (`src/components/sharing/`) invites a free guest to one note or a member to the whole vault after confirming the paid seat it adds, and can turn on a note's public link to view, comment or edit. A public-link visitor shows as "Link visitor" in the status bar, the presence avatars, the caret label and git history ([ADR 0327](adr/0327-members-guests-and-public-link-visitors.md)).

On a phone the web app shows one pane at a time, and `src/components/phone/PhoneNavigationBar.tsx` switches between the navigation drawer and the note list. With a finger, the editor toolbars and the status bar are at least 44 px tall. When a cached index exists, the remote backend paints the note list from it first and revalidates against the server in the background (`packages/collab-client/src/remoteVaultBackend.ts`).

The full variable list is in `apps/server/README.md` and the wire format in [web/protocol.md](web/protocol.md). Deploying the landing page is a separate thing; see [hosting/vercel.md](hosting/vercel.md).

## Mobile

`apps/mobile/` is an Expo app (`@metis/mobile`, React Native 0.86, Expo 57). It shares ideas with the desktop and very little code. The editor is TenTap, a Tiptap wrapper for React Native, with patches. Git runs in JavaScript through `isomorphic-git` (`src/workspace/git/`), because there is no system git on iOS.

The app opens a vault from a local folder through the Expo file system (`fileSystemWorkspaceRepository.ts`), or, in development, from your machine through a small bridge: `pnpm mobile:dev-vault` serves a vault on port 8765, and the app accepts only private network addresses for it.

Saved Kanban layouts render on mobile as a read-only board (`mobileKanbanLayouts.ts`, `mobileKanbanModel.ts`): a saved view's `presentation`, or a collection's `layouts/*.yml` record, groups the already resolved note list into the desktop column order. Opening a board never writes layout files; anything else falls back to the list. See ADR 0320 (mobile Kanban).

Desktop and mobile share the collection key, layout filename, presentation parsing, group-value and column-order rules in `src/shared/collectionPresentation.ts`. The Rust layout writer stays the only desktop writer, and a test pins its URL-safe filename encoding to the same fixture mobile reads ([ADR 0321](adr/0321-shared-kanban-layout-rules.md)).

Mobile OTA updates and analytics are off by default. They stay off until Métis-owned configuration is supplied (`updates.config.js`, `app.config.js`).

Android release builds use the same consent-bound PostHog and Sentry setup as iOS (ADR 0011). The EAS `preview` and `production` profiles name their EAS environment, and only that Métis-owned environment can supply the public `EXPO_PUBLIC_POSTHOG_*` and `EXPO_PUBLIC_SENTRY_DSN` values; a build without them keeps both Privacy switches inert. Once a user opts in, events and reports carry `distribution=play` or `android-preview`. Native crash capture stays off on Android, because the `MetisCrashReporting` module is Apple-only.

## Settings and config locations

Métis keeps its own configuration in one namespace directory, `io.github.hdoria.metis`. The location follows `mcp-server/app-config-policy.json` and `src-tauri/src/app_config.rs`:

- `$XDG_CONFIG_HOME/io.github.hdoria.metis/` when `XDG_CONFIG_HOME` is set to an absolute path.
- Otherwise `~/.config/io.github.hdoria.metis/` on macOS and Linux.
- The platform config dir on Windows, or when the preferred one is not writable.

Files in there:

| File | Holds |
|---|---|
| `settings.json` | Preferences, sync interval, release channel, telemetry choices |
| `vaults.json` | Known vaults |
| `last-vault.txt` | The vault to reopen |
| `window-state.json` | Window size and position |
| `ai-workspace-sessions.json` | Agent panel sessions |
| `ai-provider-secrets.json` | Model provider keys you entered |

`pnpm tauri dev` sets `METIS_APP_CONFIG_NAMESPACE=io.github.hdoria.metis.dev` and loads `tauri.dev.conf.json`, which names the app "Métis Dev". A dev build never reads or writes your real settings, and you can run both side by side.

Per-vault UI state (`src/hooks/useVaultConfig.ts`) lives in the webview's `localStorage` under `metis:vault-config:<path>`, which is also how the web build remembers it.

## Updates and telemetry

### The updater

Desktop updates use `tauri-plugin-updater` with signed archives. `app_updater.rs` asks `https://metisapp.com.br/updates/<channel>/latest.json`, with `stable` and `alpha` channels. The public key is in `tauri.conf.json`; the private key never enters the repository. Release automation publishes signed archives only for Apple Silicon macOS, so other platforms report that updates are unavailable, and installs owned by a system package manager are told to update through it. Release mechanics are in [macos-release.md](macos-release.md).

### Telemetry is opt-in

Nothing is sent unless you turn it on, and a build without the keys sends nothing even if you do.

- **Crash reports** go to Sentry. Rust (`telemetry.rs`) starts Sentry only when `crash_reporting_enabled` is `true` in settings and the build embedded a `SENTRY_DSN`. The frontend follows the same setting with `VITE_SENTRY_DSN`. File paths are scrubbed from events before they leave.
- **Product analytics** use PostHog, only when `analytics_enabled` is `true` and the build has `VITE_POSTHOG_KEY`.
- Both identify you only by a random `anonymous_id` stored in settings.

How to produce an instrumented build and match source maps and symbols is in [sentry-setup.md](sentry-setup.md).

## Build and CI

`pnpm build` runs `tsc -b` and the Vite build into `dist/`. `pnpm tauri build` runs that plus `bundle-mcp` and `agent-docs` before bundling. GitHub Actions runs install, lint, locale validation, the test suite and the frontend build on pushes and pull requests; the details are in [ci.md](ci.md).

A few things CI does not cover and you should run yourself when you touch them: `cargo test` for Rust changes, the mobile lint, typecheck and tests for mobile changes, and the Playwright smoke suite for editor and save changes.
