# Git

Generated from `site/concepts/git.md` for the docs route `/concepts/git`.

# Git

Métis ships no version control of its own. It runs the `git` binary already installed on your machine, inside your vault folder, and reports back what Git says. The vault stays an ordinary repository you can clone, log or rebase from a terminal.

Git is a per-vault decision. A plain folder of Markdown files opens fine without it. Switching it on is what gives you a diff per note, a history you can walk back through, sync between machines, and a safety net when an AI edit goes sideways.

## Switching it on

Open a folder that is not a repository and Métis asks once: **Enable Git for this vault?** The dialog offers **Initialize Git**, **Not now** and **Never for this vault**. The command palette has the same action as **Initialize Git for Current Vault**.

`git init` from Métis also writes a `.gitignore` that excludes `.metis/settings.json`, because those settings are machine-specific and committing them makes every device fight over the same file.

Settings has a master switch under Git, **Enable Git features**, described in the app as "Show Git status, history, changes, commits, sync, and AutoGit controls throughout Métis." Turn it off and the status bar shows **Git disabled**.

## Which git binary runs

Settings exposes a **Git provider** row with two choices, **Native Git** and **WSL2 Git**. The WSL option adds a **WSL distribution** picker, and **Test Git provider** probes the selection before you save it, answering with **Connection works. {version}** or **Connection failed. {message}**.

Métis also carries a short list of Git environment variables from your login shell into the commands it runs, including `GIT_AUTHOR_NAME`, `GIT_CONFIG_GLOBAL` and `XDG_CONFIG_HOME`. A `git` that works in your terminal usually works in Métis for the same reason.

## The vault is the content boundary

A vault can be a subfolder of a bigger repository. Métis finds the enclosing work tree with `git rev-parse --show-prefix` and treats only the vault folder as content.

Sumi Advocacia, for example, could keep a repository at `~/Documents/sumi-office` with the Métis vault in its `sumi` subfolder. Notes come only from `sumi`, and so do the status list, diffs, note history and every commit Métis makes. Pull, push, the current branch and any merge in progress are still repository-wide, because Git has no narrower notion of them.

Settings shows the resolved **Git repository root** whenever it differs from the vault, with the warning that repository-wide sync actions use the parent folder while status and commits stay scoped to the vault.

## What Git powers in the UI

**Changes** lists every pending file, with **Restore note** and **Discard changes** per row. **History** walks the vault's commits. The editor toolbar has a **Git diff** toggle for the note you are reading, and note history goes back 20 commits for that file.

The status bar carries the branch name, **In sync with remote**, **{count} ahead**, **{count} behind** or **No remote**, plus the last sync time.

Note dates come from Git too. One `git log --name-only` pass gives Métis the author date of the oldest commit touching a file as its created date and the newest as its modified date. A file with no commits yet falls back to filesystem metadata.

## Commands never wait for a prompt

Routine Git calls run with `GIT_TERMINAL_PROMPT=0`, `GCM_INTERACTIVE=0`, `GCM_GUI_PROMPT=0` and stdin closed. A missing credential fails fast with a message, and a background pull never hangs on a hidden prompt.

The exception is the fetch and push that happen while you connect a remote. Those run interactively so your credential helper can ask once and store the answer. See [Git Authentication](/troubleshooting/git-auth) when that fails.

## Commit author

Before committing, Métis reads `user.name` and `user.email`. If neither local nor global config has them, it writes local fallbacks (`Metis` and `vault@metis.default`) so the commit still lands. Set your own identity with `git config --global user.name` and `git config --global user.email`, and your commits carry your name.

The commit dialog shows the resolved **Commit author** and warns when the repository's author differs from your global one.

## Where the cache lives

The derived vault index sits in `~/.metis/cache`, in a file named after a hash of the vault path, and is invalidated when `HEAD` moves. It stays outside the vault, so it never appears in a diff and never travels to a remote.

Next: [Add a Git remote](/guides/connect-a-git-remote) and [Commit and push](/guides/commit-and-push).