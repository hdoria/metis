---
status: accepted
date: 2026-11-28
---

# 0018. Server commits use plain fsync on Linux

## Context

ADR 0309 (ported from upstream) says an acknowledged save is durable because every git command runs with `core.fsync=committed,reference` and `core.fsyncMethod=batch`. The git documentation (git-config, `core.fsyncMethod`) expects `batch` to be as safe as `fsync` only on macOS with HFS+ or APFS and on Windows with NTFS or ReFS. The Métis server runs on Linux (`node:22-bookworm-slim`), where `batch` stages loose objects with writeout-only flushes and does not promise the same durability. A fresh-context review of the port flagged it.

## Decision

`apps/server/src/git.ts` runs git with `core.fsyncMethod=fsync`, keeping `core.fsync=committed,reference`. Every loose object, and the ref that names the commit, gets a full `fsync` before git reports success. This replaces only the `batch` detail of ADR 0309; the rest of 0309 stands.

## Consequences

What it costs:

- A save pays one `fsync` per new loose object (blob, trees, commit) instead of one batched flush. A save touches a handful of objects, so the cost stays small, but it is not measured on the production box yet.
- Upstream code or docs that set `batch` again need this line kept on the next port.

What it makes easy:

- "An acknowledged save survives a crash" holds on the filesystem the server actually runs on, without relying on platform-specific git behavior.
