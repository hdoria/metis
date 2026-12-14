---
type: ADR
id: "0332"
title: "Live Markdown note links mirror the Rust parser"
status: active
date: 2026-12-12
---

## Context

Standard Markdown links such as `[Plan](notes/plan.md)` and wikilinks both express relationships between notes. The previous scanner counted wikilinks. Parsing on every keystroke slowed the editor, and parsing only during a vault scan would leave Backlinks stale while a note is open.

## Decision

The native scanner resolves Markdown links to existing notes within the vault. The editor metadata worker extracts candidates after an idle delay and resolves them against the open note list. The web server shares the TypeScript parser in `packages/vault-index` and resolves links against indexed paths the requester can read. The server stores unresolved destinations only in its derived index, so it can refresh referring entries when a target appears or disappears without rereading their note files.

The search rules mirror the native parser for Markdown escapes, relative paths, encoded destinations, code blocks, and nested links. Frontmatter, attachments, images, and external URLs do not add Markdown backlinks.

## Consequences

The native derived cache and web server index rebuild once after upgrade. The browser can continue opening its old snapshot offline and refreshes it from the server on the next online startup or manual refresh. The filesystem can resolve symlinks and case behavior that a browser's path list cannot represent. Keep the Rust and TypeScript parser tests aligned when changing either implementation.
