# Commit and push

Generated from `site/guides/commit-and-push.md` for the docs route `/guides/commit-and-push`.

# Commit and push

At Sumi Advocacia most people never press a Git button. AutoGit commits their edits in the background, and the person who cares about history (Helena, mostly) commits by hand when a change deserves a real message.

## AutoGit

Settings, Git section, **Enable AutoGit**. It needs a vault that is a Git repository. Once on, Métis commits saved changes and pushes them if there is a remote.

A commit happens after one of two waits:

| Setting | Default | Counts from |
| --- | --- | --- |
| **Idle threshold (seconds)** | 90 | your last edit |
| **Inactive-app grace period (seconds)** | 30 | the moment the Métis window lost focus |

It skips the run when there is nothing to commit or when the editor still holds unsaved text, so it never commits half a word.

Messages are plain counts by default: `Updated 3 notes`, or `Updated 3 files` if something besides Markdown changed. **Use AI for AutoGit commit messages** asks your configured model for a short description instead, and drops back to the count when the model does not answer.

A failure shows a toast, "AutoGit failed: {error}". The most common one on a fresh machine is a missing author, and that toast tells you the two `git config --global` commands (`user.name`, `user.email`) to run.

## Pulls happen on their own

Whether or not AutoGit is on, Métis pulls when the vault opens, when the window comes back into focus, and every **Pull interval (minutes)** (Sync & Updates, default 5). Pulls requested less than 30 seconds apart run once.

So Lívia can finish the monthly billing close on her laptop and shut it, and when Caio clicks into Métis the next morning the notes are already on his machine.

## Committing by hand

The **Commit** button is in the status bar; the palette calls it **Commit & Push**. Hover it to see what it will do: **Commit and push changes** with a remote, **Commit changes locally** without one. In the second case the dialog also says "This vault has no git remote configured. Métis will create a local commit only."

The dialog shows the changed files, the **Commit author** Git resolved, and a message box (`Commit message...`). `Cmd+Enter` or `Ctrl+Enter` commits.

**Generate** drafts the message from the diff. With an AI target configured you get "Drafted commit message with AI"; without one, "Drafted commit message from changed files", built from the file names. No changes gives "No changed files to summarize". The palette version is **Generate Commit Message from Diff**.

Before committing, I open **Changes** and read the diffs, especially after an agent has been in the vault. Each row has **Restore note** and **Discard changes** for the edits that should not ship. My rule is one matter per commit: if a partner asks why the Aurora defense note changed, the answer should be one commit, not a sweep across three clients.

## When a push bounces

Métis sorts push errors into four messages:

| Message | Meaning |
| --- | --- |
| **Push rejected: remote has new commits. Pull first, then push.** | Another machine pushed first |
| **Push failed: authentication error. Check your credentials.** | Git could not log in; see [Git Authentication](/troubleshooting/git-auth) |
| **Push failed: network error. Check your connection and try again.** | Offline or the host is down |
| **No remote configured.** | Add one: [Add a Git remote](/guides/connect-a-git-remote) |

The fix for the first is pull, then push again. Métis pulls with `git pull --no-rebase`, so you get a merge commit and nobody's history is rewritten. The result is "Already up to date", a count of updated vault files, or "Merge conflict in {n} file(s)", which is covered in [Merge conflicts](/troubleshooting/sync-conflicts).

If the vault is a subfolder of a larger repository, these messages start with `Parent repository:`. Pull and push work on the whole repository; status and commits stay inside the vault folder.