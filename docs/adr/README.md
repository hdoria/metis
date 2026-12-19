# Architecture decisions

These are the decisions Métis is built on. Each record says what I chose, why, and what it costs. Start a new one with `/create-adr` (see `.claude/commands/create-adr.md`).

| ADR | Decision | Status |
|---|---|---|
| [0001](0001-notes-are-markdown-files-in-a-folder-you-own.md) | Notes are Markdown files in a folder you own | accepted |
| [0002](0002-tauri-2-desktop-shell-with-rust-commands.md) | Tauri 2 desktop shell with Rust commands | accepted |
| [0003](0003-derived-cache-lives-outside-the-vault.md) | Derived cache lives outside the vault | accepted |
| [0004](0004-git-is-the-sync-mechanism.md) | Git is the sync mechanism | accepted |
| [0005](0005-blocknote-editor-with-a-yjs-markdown-codec.md) | BlockNote editor with a Yjs and Markdown codec | accepted |
| [0006](0006-types-and-views-are-files-in-the-vault.md) | Types and views are files in the vault | accepted |
| [0007](0007-mcp-server-lets-ai-agents-work-on-the-vault.md) | An MCP server lets AI agents work on the vault | accepted |
| [0008](0008-expo-mobile-app-reads-the-same-vault.md) | Expo mobile app reads the same vault | accepted |
| [0009](0009-web-build-talks-to-a-remote-vault-server.md) | Web build talks to a remote vault server | accepted |
| [0010](0010-signed-desktop-updates-from-metisapp.md) | Signed desktop updates from metisapp.com.br | accepted |
| [0011](0011-crash-reports-and-analytics-are-opt-in.md) | Crash reports and analytics are opt-in | accepted |
| [0012](0012-en-json-is-the-canonical-locale-keyset.md) | en.json is the canonical locale keyset | accepted |
| [0013](0013-metis-keeps-its-own-palette.md) | Métis keeps its own palette and skips the upstream color system | superseded by 0017 |
| [0014](0014-graph-map-mode-groups-notes-by-community.md) | Graph Map mode groups notes by community | accepted |
| [0015](0015-map-mode-detects-communities-in-the-layout-worker.md) | Map mode detects communities in the layout worker | accepted |
| [0016](0016-graph-timeline-mode-shows-dated-notes-over-time.md) | Graph Timeline mode shows dated notes over time | accepted |
| [0017](0017-metis-adopts-the-upstream-color-system-on-pine.md) | Métis adopts the upstream color system, anchored on pine | accepted |
| [0018](0018-server-commits-use-plain-fsync-on-linux.md) | Server commits use plain fsync on Linux | accepted |
| [0019](0019-the-repository-and-its-releases-are-public.md) | The repository and its releases are public | accepted |
| [0020](0020-web-ai-uses-the-vault-server.md) | Web AI uses a model configured on the vault server | accepted |
| [0021](0021-android-builds-use-metis-release-profiles.md) | Android previews and store bundles use Métis EAS profiles | accepted |
| [0022](0022-mobile-managed-vault-copies.md) | Remove and reuse app-managed mobile vault copies | accepted |
| [0023](0023-mcp-local-access-controls.md) | Restrict the local MCP bridges and vault lifecycle | accepted |
| [0024](0024-alpha-builds-turn-on-graph-and-base-views.md) | Alpha builds turn on the Graph and `.base` Views | accepted |
| [0025](0025-linux-and-windows-compatibility-builds.md) | Linux and Windows compatibility builds run in GitHub Actions | accepted |
| [0301](0301-note-collection-layouts.md) | Note collections use registered layouts | accepted |
| [0302](0302-kanban-layout-owns-the-workspace.md) | Non-list layouts own the workspace and declare their header controls | active |
| [0303](0303-calendar-collection-layout.md) | Calendar collection layout and per-layout renderer bindings | active |
| [0304](0304-graph-collection-layout-behind-a-flag.md) | Graph collection layout on sigma.js, released behind the graph_layout flag | active |
| [0305](0305-claude-power-user-inherits-user-mcp-servers.md) | Claude Code Power User inherits the user's MCP servers | proposed |
| [0306](0306-live-graph-interaction-with-d3-force-in-a-worker.md) | Live graph interaction: d3-force in a worker, sigma node drag, animated emphasis and zoom-aware labels | active |
| [0307](0307-palette-scales-and-semantic-color-roles.md) | Color system: one warm gray and a 50–950 scale per hue, with semantic roles and a color lint | active |
| [0309](0309-saves-never-wait-for-the-git-remote.md) | Saves never wait for the git remote: network off the vault lock, retried pushes, deferred index writes | active; its `fsyncMethod=batch` detail is superseded by 0018 |
| [0310](0310-acknowledged-saves-keep-their-path-in-a-replay.md) | Acknowledged saves keep their path when a background push meets a remote change | active |
| [0311](0311-remote-saved-view-discovery.md) | Discover saved views from Métis remote files | active |
| [0312](0312-note-history-checkpoints-on-the-remote.md) | Note history and restore through store-agnostic checkpoints on the Métis remote | active |
| [0313](0313-desktop-panel-altitude.md) | Three levels of desktop workspace panels | active |
| [0314](0314-desktop-workspace-motion.md) | Fast, local motion for the desktop workspace | proposed |
| [0315](0315-web-offline-edits-outbox.md) | Web offline edits: a device outbox replayed through the server's stale-write rule | active |
| [0319](0319-obsidian-bases-as-the-saved-view-format.md) | Obsidian Bases files become the saved View format | active; its Feature flag section is superseded by 0024 |
| [0320](0320-desktop-pdf-paper-size-control.md) | Selected paper size reaches the desktop PDF print operation | accepted |
| [0320](0320-mobile-kanban-read-projection.md) | Mobile Kanban is a read-only projection of shared collection layouts | accepted |
| [0321](0321-shared-kanban-layout-rules.md) | Share Kanban layout rules across desktop and mobile | accepted |
| [0322](0322-always-show-scrollbars-setting.md) | Always show scrollbars is an installation-local Settings switch | active |
| [0323](0323-desktop-table-column-alignment-and-moves.md) | Desktop table column alignment lives in Markdown separator markers | active |
| [0324](0324-editor-font-and-size-settings.md) | Editor font and font size are installation-local Settings choices | active |
| [0327](0327-members-guests-and-public-link-visitors.md) | Members take a paid seat, named guests are note-scoped and free, and public-link visitors are an anonymous link: subject on one note | active |
| [0329](0329-heading-wikilinks-and-settled-heading-rename-rewrites.md) | Heading wikilinks (`[[Note#Heading]]`) and settled heading-rename link rewrites | active |
| [0330](0330-editor-image-uploads-use-raw-byte-transport.md) | Desktop editor image uploads use raw IPC bytes | active |
| [0332](0332-live-markdown-note-links-mirror-the-rust-parser.md) | Standard Markdown backlinks are resolved in the native scanner, editor and web index | active |
| [0334](0334-a-pinned-favorite-scopes-the-sidebar-like-a-pinned-view.md) | A pinned favorite scopes the sidebar like a pinned view | active |
| [0337](0337-android-phone-back-moves-up-one-screen.md) | Android phone Back moves up one screen | active |
| [0338](0338-desktop-mermaid-mindmaps-use-the-tidy-tree-layout.md) | Shared Mermaid mindmaps use the tidy-tree layout | active |

Numbers 0001 to 0299 are decisions made for Métis. Numbers from 0301 come from upstream Tolaria and keep its numbering, so later ports line up; Métis never writes a new record in that range.
