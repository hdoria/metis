# Git asks for credentials

Generated from `site/troubleshooting/git-auth.md` for the docs route `/troubleshooting/git-auth`.

# Git asks for credentials

## The symptom

Push comes back as **Push failed: authentication error. Check your credentials.** Connecting a remote comes back as "Could not connect to that remote because git reported an authentication error. Check your credentials and try again." Meanwhile the same `git push` works in your terminal.

## Why the terminal is not a fair test

Every routine Git command Métis runs is non-interactive on purpose. It sets `GIT_TERMINAL_PROMPT=0`, `GCM_INTERACTIVE=0` and `GCM_GUI_PROMPT=0`, and closes stdin.

That means any credential path that depends on somebody typing a password fails instantly in Métis and succeeds in your terminal, where you are there to answer. A background pull that blocks on a hidden prompt would be worse than one that fails with a message, so Métis chose the message.

Reproduce what Métis actually does:

```bash
cd ~/Documents/sumi
git remote -v
GIT_TERMINAL_PROMPT=0 git fetch origin
```

If that fetch fails, the problem is entirely at the Git level and no Métis setting will fix it.

## What counts as an auth error

Métis classifies the failure by what Git wrote to stderr. These phrases are treated as authentication problems: `authentication failed`, `could not read username`, `permission denied`, `403` and `invalid credentials`. While connecting a remote, `repository not found` is treated the same way, because a private repository you cannot read looks identical to one that does not exist.

Anything about resolving a host or a refused connection is classified as a network error instead, and says so.

## Fixes that survive a non-interactive shell

Use an SSH key. Add it to your agent so no passphrase prompt is needed during a push:

```bash
ssh-add --apple-use-keychain ~/.ssh/id_ed25519
ssh -T git@github.com
```

Or use a credential helper that answers without asking. `gh auth login` configures one for GitHub HTTPS remotes, and Git Credential Manager works the same way on Windows. On macOS, Métis runs `git credential fill` for HTTPS remotes while connecting, so a credential already in the Keychain is picked up without a prompt.

Or switch the remote to SSH, which skips the whole question:

```bash
git remote set-url origin git@github.com:sumi-advocacia/sumi.git
```

## If Git config looks different inside Métis

Métis carries a small set of Git environment variables from your login shell into the commands it runs, including `GIT_CONFIG_GLOBAL`, `GIT_CONFIG_SYSTEM` and `XDG_CONFIG_HOME`. A setting exported only from an interactive shell profile such as `~/.zshrc` never reaches the app; export it from your login profile.

On Windows, confirm you are on the Git you think you are. Settings has a **Git provider** row with **Native Git** and **WSL2 Git**, and **Test Git provider** reports **Connection works. {version}** for the one currently selected. Credentials configured in WSL do not apply to native Windows Git, or the reverse.

## Recovery

Once `GIT_TERMINAL_PROMPT=0 git fetch origin` succeeds from the vault folder, retry the push from Métis. The status bar chip updates to **In sync with remote** once it lands. A push that Git rejects because the remote moved ahead is a separate problem, covered in [Commit and push](/guides/commit-and-push).