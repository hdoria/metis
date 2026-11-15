---
status: accepted
date: 2026-11-14
---

# 0009. Web build talks to a remote vault server

## Context

Some people cannot install a desktop app, and some vaults are shared by a team that wants to edit the same note at the same time. A browser cannot open a folder on someone's disk and keep it synced, so the web build needs a server to hold the vault.

I wanted that server to keep the same rules: the vault is a git repository of Markdown files, and the server is one more client of it.

## Decision

`apps/server/` is a small Node service (Node 22.14 or newer, `git` on the `PATH`) that hosts one vault as a git working clone. It exposes a file API under `/v1` and a live Yjs channel at `/v1/collab/docs/<docId>`.

- Every save is a git commit, made after a pull and followed by a push. A write based on an old revision becomes a conflict copy.
- It pulls from the remote every 30 seconds by default (`METIS_VAULT_FETCH_INTERVAL_MS`), so desktop pushes reach open documents.
- Every route except `/healthz` needs a bearer token, `METIS_SERVER_TOKEN`, of at least 16 characters. The server does not start without one.
- It binds `127.0.0.1:8787` by default and speaks plain HTTP. Binding a public address needs `METIS_SERVER_ALLOW_NON_LOOPBACK=1` and belongs behind a TLS proxy.

The web build (`pnpm build:web`, config in `apps/web/`) reuses the desktop React UI. When the page defines `METIS_REMOTE_URL` and `METIS_REMOTE_TOKEN`, `src/lib/vaultBackend` uses the remote backend from `packages/collab-client` in place of Tauri commands.

## Consequences

What it costs:

- Someone has to run the server, hold the token and put TLS in front of it. That is real operations work for a free app.
- The server runs the Markdown codec headless ([0005](0005-blocknote-editor-with-a-yjs-markdown-codec.md)), so codec bugs now affect a shared vault.
- Live collaboration and git sync meet on the server. A commit pulled from git has to merge into an open Yjs document, or fork into a conflict copy.

What it makes easy:

- The office at Sumi Advocacia can share one vault in the browser while partners keep using desktop on the same git repository.
- The UI code is the same on desktop and web; only the `VaultBackend` changes.
