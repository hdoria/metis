# Add a Git remote

Generated from `site/guides/connect-a-git-remote.md` for the docs route `/guides/connect-a-git-remote`.

# Add a Git remote

Helena set up the firm's vault this way: she created an empty private repository on the Git host, copied its SSH URL into Métis, and every note she had already committed went up in the first push. Until then the vault had history but lived on one disk. The remote is what puts it on a second machine.

## Connect it

1. Click the remote chip in the status bar (**Add a remote to this vault**), or run **Add Remote to Current Vault** from the command palette.
2. Paste the URL into **Repository URL**, either `git@host:owner/repo.git` or `https://host/owner/repo.git`.
3. Press **Connect Remote**.

Métis adds it as `origin`, checks that Git has a commit author, and runs a fetch with `--prune` to see what is already there.

Métis has no login of its own for Git hosts. It calls the system `git`, so whatever already works in your terminal (SSH keys, Git Credential Manager, another credential helper) works here.

## What Métis checks before pushing

The safe cases go through:

- **An empty repository.** Your branch is pushed with `-u`, and Métis confirms it pushed your local commits and now tracks `origin/<branch>`.
- **A repository made from this vault**, where your branch exists, shares a base with yours and is not ahead. Métis pushes and sets tracking; your commits stay as they are.

Anything else is turned down, and the `origin` it just added is removed, so a failed attempt changes nothing:

| Situation | What you see |
| --- | --- |
| Branches exist, none with your branch's name | "This repository already has git branches, but not '{branch}'. Use an empty repository or one created from this vault." |
| No shared history | "This repository has unrelated history. Use an empty repository or one created from this vault." |
| The remote branch has commits you lack | Refused. Which side wins is your call, so sort it out in a terminal. |
| The vault already has a remote | "This vault already has a remote configured." Change or remove it with `git remote` |

I prefer it strict. Merging a stranger's history into a client vault by accident is a worse outcome than an error message.

## Logging in

The fetch and push in this flow are the only Git calls Métis runs interactively, so a credential helper can ask once and remember. For HTTPS remotes on macOS it also runs `git credential fill` first, which picks up a password the Keychain already has.

Every later call (background pulls, pushes, status) is non-interactive and fails with a message. So if connecting reports an authentication problem, fix Git itself before going further: [Git Authentication](/troubleshooting/git-auth).

## Afterwards

The status bar chip shows where you stand against `origin`: **In sync with remote**, **{count} ahead** or **{count} behind**. Day-to-day work is in [Commit and push](/guides/commit-and-push).