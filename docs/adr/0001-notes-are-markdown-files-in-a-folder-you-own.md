---
status: accepted
date: 2026-11-14
---

# 0001. Notes are Markdown files in a folder you own

## Context

A personal knowledge app outlives most of the apps you use to read it. I have lost notes to two services that shut down and one that changed its export format, and I did not want Métis to be the fourth.

The question was where a note actually lives. A database gives fast queries and easy schema changes. A folder of plain files gives you `grep`, `git`, Finder, any other editor, and a backup story you already have.

## Decision

A vault is a folder on disk. Every note is a `.md` file with optional YAML frontmatter at the top, and that file is the source of truth. Métis reads it, writes it back, and keeps nothing about the note's content anywhere the user cannot see.

A note for Helena Sumi at Sumi Advocacia is `~/Documents/sumi/person-helena-sumi.md`, and that filename is what other notes link to: `[[person-helena-sumi]]`. The title on screen comes from the first `# Helena Sumi` heading in the body (`extract_title` in `src-tauri/src/vault/parsing.rs`), with a frontmatter `title` and then the filename as fallbacks. If a frontmatter `title` drifts from the filename, `src-tauri/src/vault/title_sync.rs` rewrites the `title`. The file name wins.

App preferences live outside the vault, in the config directory for `io.github.hdoria.metis`. The vault holds what belongs to the notes; the app config holds what belongs to one install.

## Consequences

What it costs:

- Every query starts from files. Listing, filtering and backlinks need a scan, so Métis keeps a derived index (see [0003](0003-derived-cache-lives-outside-the-vault.md)).
- Other programs edit the same files at any moment. The desktop app runs a file watcher (`src-tauri/src/vault_watcher.rs`, on the `notify` crate) and has to handle temp files, renames and half-written saves.
- A rename touches more than one file, because every wikilink that points at the old slug has to follow. `src-tauri/src/vault/rename.rs` rewrites those links, and it has to stay correct.
- There is no schema to enforce. Frontmatter can be anything, and the parser has to tolerate whatever a person or a script wrote.

What it makes easy:

- Sync, history and backup come from tools that already exist (see [0004](0004-git-is-the-sync-mechanism.md)).
- AI agents, scripts and the mobile app work on the same files without an export step.
- Any text editor opens a vault, with or without Métis installed.
