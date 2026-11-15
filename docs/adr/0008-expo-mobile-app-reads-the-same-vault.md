---
status: accepted
date: 2026-11-14
---

# 0008. Expo mobile app reads the same vault

## Context

Notes are useful on the phone mostly for reading, quick capture and small edits between meetings. A phone app that needs its own format or its own sync would break the promise that the vault is just files.

## Decision

The mobile app lives in `apps/mobile/` and is built with Expo and React Native. It opens the same vault folder format as desktop and syncs it with git (see [0004](0004-git-is-the-sync-mechanism.md)).

- Files are read and written through `expo-file-system` in `apps/mobile/src/workspace/fileSystemWorkspaceRepository.ts`.
- Parsing rules that must match desktop are imported from the main app's `src/utils/`, such as `relationshipKeys`, `systemMetadata` and `noteSlug`, so slugs and relationships come out the same on both.
- Saved views come from the vault's `views/` folder, like desktop ([0006](0006-types-and-views-are-files-in-the-vault.md)).

Over-the-air updates through `expo-updates` stay off unless a channel and project id are configured (`apps/mobile/updates.config.js`). Mobile analytics is off by default as well.

## Consequences

What it costs:

- The screens are a second UI, written in React Native. A feature that ships on desktop does not appear on mobile for free.
- Sharing code by importing from `src/utils/` couples the two apps. A change there needs both test suites.
- Git on the phone runs in JavaScript, which is slower than the system binary on large vaults.

What it makes easy:

- Rafael can open the Vale Norte contract note on his phone, add a line after a call, and see it on his laptop after the next sync.
- There is one vault format to document, test and migrate.
