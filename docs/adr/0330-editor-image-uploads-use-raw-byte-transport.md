---
type: ADR
id: "0330"
title: "Editor image uploads use raw byte transport"
status: active
date: 2026-12-10
---

## Context

Tolaria reported out-of-memory errors when people pasted large images into the desktop editor (TOL-549). The shared upload path built a string from the file, base64-encoded it, and sent it to Tauri in JSON. Métis already sent large note saves as raw IPC bytes.

## Decision

Send desktop paste and browser-style drop uploads to `save_image_bytes` with a raw IPC body. Encode the vault path and filename as UTF-8 base64 in `x-metis-vault-path` and `x-metis-image-filename`. The command uses the existing attachment writer, asset scope, and worktree mutation guard. The existing `save_image` JSON command continues to serve its callers.

## Consequences

The webview no longer builds a string from the image. Both sides still buffer the file, and large clipboard images continue to require memory proportional to their size. The standalone browser and remote server retain their existing upload paths.
