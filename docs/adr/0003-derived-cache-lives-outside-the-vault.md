---
status: accepted
date: 2026-11-14
---

# 0003. Derived cache lives outside the vault

## Context

Scanning every file on launch is fine for a few hundred notes and slow for tens of thousands. Métis needs a cache of parsed entries: titles, types, frontmatter, relationships, modified dates.

The obvious place for that cache is inside the vault, next to the notes. That puts machine state into a folder people sync with git, so every launch on every machine produces a diff nobody wrote.

## Decision

The vault cache lives in the user's home directory, outside the vault: `~/.metis/cache/<hash>.json`. The hash is a 16-character hex digest of the normalized vault path (`vault_path_hash` in `src-tauri/src/vault/cache.rs`). Tests point it elsewhere with `METIS_CACHE_DIR`.

The cache is derived data. Deleting it is always safe; Métis rebuilds it from the files on the next open. The vault contains notes, types, views and attachments, and nothing the app could regenerate.

## Consequences

What it costs:

- Each machine builds its own cache. A fresh laptop pays a full scan the first time it opens a large vault.
- The key is the path. Move the vault to a new folder and Métis treats it as a new cache and rebuilds.
- Cache invalidation is real work. `cache.rs` asks git which files changed, including uncommitted ones, to decide what to reparse, and a bug there shows stale data until the next rebuild.

What it makes easy:

- `git status` in the vault shows only what a person or agent changed.
- No `.gitignore` rule is needed to keep app state out of commits; a test in `src-tauri/src/git/mod_tests.rs` checks that.
- Two installs that share a vault through git never fight over a cache file.
