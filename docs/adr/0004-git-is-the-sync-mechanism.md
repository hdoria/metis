---
status: accepted
date: 2026-11-14
---

# 0004. Git is the sync mechanism

## Context

Once notes are files ([0001](0001-notes-are-markdown-files-in-a-folder-you-own.md)), sync is a question of moving files between devices without losing edits. I did not want to run a sync service, store anyone's notes on my servers, or invent a merge protocol.

Git already moves text files, keeps history, detects conflicts and has free hosting everywhere.

## Decision

A vault syncs through a git remote the user picks. Métis commits, pulls and pushes on the user's behalf and shows history and conflicts in the app.

- Desktop shells out to the system `git` binary. The code is in `src-tauri/src/git/`: clone, connect, commit, remote status, conflict handling, history.
- Mobile has no `git` binary, so it uses `isomorphic-git` over the Expo file system (`apps/mobile/src/workspace/git/expoGitFileSystem.ts`), with `diff3` for merges.
- The server ([0009](0009-web-build-talks-to-a-remote-vault-server.md)) holds a working clone and makes every save one commit: pull, write, commit, push.

On the server, a write based on an outdated revision becomes a conflict copy next to the note, so neither side is overwritten.

## Consequences

What it costs:

- Sync needs a git remote. For someone at Sumi Advocacia who has never heard of git, setting up a private repository is the hardest step in onboarding.
- Desktop depends on `git` being installed and on the user's credentials working from the app.
- Conflicts happen, and they surface as files. Caio editing a deadline note on his phone while Bianca edits it on desktop produces a conflict copy someone has to resolve.
- Two git implementations (system git and isomorphic-git) can disagree in edge cases.

What it makes easy:

- Full history of every note, with no extra storage on my side.
- Any host works: GitHub, a self-hosted server, a bare repo on a NAS.
- People who already use git can work on the vault from the terminal and Métis picks the changes up.
