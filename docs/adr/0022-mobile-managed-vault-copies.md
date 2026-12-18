---
status: accepted
date: 2026-12-18
---

# 0022. Mobile removes the vault copies it manages

## Context

The mobile app keeps two kinds of vault copies in its own sandbox: Git clones under `Git Vaults/` and imported folder copies under `Local Vaults/local-<id>`. Removing a vault from the list used to drop only the catalog entry, so the full copy stayed on the phone where the user could not see or reach it. Retrying a clone also added another full copy of the same repository each time. Tolaria changed both behaviors (#1390 and its follow-up), and Métis takes the change. The alternative was to keep the copies and only hide them, which leaks storage with no way to recover it from the app.

## Decision

Cloning a repository that the catalog already holds, with its `.git` still present, reopens that copy instead of cloning again. Removing a Git vault or an app-made imported copy deletes the copy along with the catalog entry. The app never deletes a linked folder or any directory outside `Git Vaults/` and `Local Vaults/local-<id>`.

Before the confirmation, the app reads what removal would lose. A Git copy counts as having pending work when it has uncommitted edits, ignored files stored only on the device, commits missing from the last known `origin` tip, a detached HEAD, or history it cannot read. An imported copy always counts as pending because it has no remote. Pending copies get wording that names the loss and a "Delete changes and remove vault" button. The check is local and trusts the remote refs left by the last fetch or push. The app checks again under the workspace lock before deleting and asks for a new confirmation if pending work appeared in the meantime.

## Consequences

Removing a vault is now destructive for app-managed copies, and only the confirmation stands between the user and losing unsynced edits. Because the check uses the remote tip from the last fetch or push, a commit that exists only on the phone is always reported as pending. Linked folders and external directories behave as before.
