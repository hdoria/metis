# Merge conflicts

Generated from `site/troubleshooting/sync-conflicts.md` for the docs route `/troubleshooting/sync-conflicts`.

# Merge conflicts

## The symptom

A pull comes back as "Merge conflict in {n} file(s)". The status bar switches to **Conflict** with a **{count} conflicts** chip and **Resolve merge conflicts** on hover. Opening an affected note shows the banner **This note has a merge conflict**.

This happens when the same note changed here and on the other machine between syncs. Caio Mendes rewrote the weekly deadline review on the office desktop, Bianca Torres edited the same note on her laptop, and neither pulled first.

## Resolve it

Leave the conflicted note alone in the editor first: the file now holds Git's conflict markers and the index has an unmerged entry, and saving over that only makes the next step messier. Then open the resolver from the status bar or run **Resolve Conflicts** from the command palette. The dialog is titled **Resolve Merge Conflicts** and lists every conflicted file with three choices per row:

- **Keep mine** (`K`) takes your version, through `git checkout --ours`
- **Keep theirs** (`T`) takes the incoming version, through `git checkout --theirs`
- **Open in editor** (`O`) opens the file so you can merge the two by hand

Each resolved row is labelled **Keeping mine**, **Keeping theirs** or **Edited manually**, so you can see what you decided before committing. Arrow keys and `Tab` move between rows.

When every file is resolved, press **Commit & continue** or hit `Enter`. Métis checks the state of the repository and runs the right command: `git rebase --continue` when a rebase is in progress, `git commit -m "Resolve merge conflicts"` when it is a merge.

Try to commit with something unresolved and it refuses with "Cannot commit: {n} file(s) still have unresolved conflicts".

Then push. If the push is rejected with "Push rejected: remote has new commits. Pull first, then push.", the other machine moved again while you were resolving. Pull and repeat.

## When a conflict is hopeless

Nothing stops you from doing it in a terminal, and sometimes that is faster:

```bash
cd ~/Documents/sumi
git status
git diff --name-only --diff-filter=U
```

Resolve, `git add`, finish the merge or rebase, and reload the vault. Métis reads the repository state fresh and the conflict chip clears.

## On mobile

The mobile app handles this differently. An unmergeable change from another device is written beside your note as a separate file, your edits are kept, and you get "Conflict copy saved" with the file name. Those files carry a **Conflict copy** badge in the note list. Open both, merge what matters, delete the copy.

## Making them rarer

Most conflicts at Sumi come from a note that sat unpushed for days. **Enable AutoGit** commits and pushes after an editing pause or when the window loses focus ([Commit and push](/guides/commit-and-push)), which keeps every machine close to the remote.

On the pull side, Métis pulls when a vault opens and when its window comes back into focus. Switching to the laptop, bringing Métis forward and giving it a second is usually enough.

Size matters too. Resolving a commit that touched one matter takes a few minutes; one that touched half the vault takes the afternoon. That is the main reason to ask an AI agent for one change per commit.