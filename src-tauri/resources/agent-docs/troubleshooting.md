# Agent not detected

Generated from `site/troubleshooting/ai-agent-not-found.md` for the docs route `/troubleshooting/ai-agent-not-found`.

# Agent not detected

## The symptom

The AI panel says "{agent} is not available on this machine" and the input placeholder reads "{agent} is not installed. Open AI Agents in Settings." Settings marks it **missing** under **Recognized local agents**.

Métis starts agents as local programs, so the first job is finding the executable.

## Check the agent first

Each agent is probed by command name. Run yours directly in a terminal:

| Agent | Command |
| --- | --- |
| Claude Code | `claude` |
| Codex | `codex` |
| GitHub Copilot CLI | `copilot` |
| OpenCode | `opencode` |
| Pi | `pi` |
| Antigravity CLI | `agy` |
| Kiro CLI | `kiro-cli` |
| Hermes Agent | `hermes` |

Métis reads the version with `--version`, so that is the check that matters:

```bash
claude --version
```

No output means there is nothing to detect. Install the agent and reopen Métis. The error message carries the install page for each one, for example "Claude CLI not found. Install it: https://docs.anthropic.com/en/docs/claude-code" or "Codex CLI not found. Install it: https://developers.openai.com/codex/cli".

If the binary runs but `--version` fails, Settings shows the agent as installed with **No version detected**. It will still launch.

## When it works in your shell and not in Métis

This is the common case, and it is a `PATH` problem. A desktop app launched from the Dock or Start menu inherits a different environment from the one your shell builds.

Métis looks in three places, in order:

1. `PATH`, through `which` on macOS and Linux or `where` on Windows.
2. Known install locations. The exact list differs per agent, and between them it covers `~/.local/bin`, mise and asdf shims, `~/.npm-global/bin`, `~/.npm/bin`, `~/.bun/bin`, Homebrew and Linuxbrew prefixes, every `~/.nvm/versions/node/*/bin`, plus `AppData/Roaming/npm`, `AppData/Local/pnpm` and `scoop/shims` on Windows.
3. Your login shell, by running `$SHELL -lc 'command -v <name>'` and falling back to `/bin/zsh` then `/bin/bash`.

So the fix is to make the agent reachable from a login shell. Move the `PATH` export from `~/.zshrc` to `~/.zprofile`, or install the CLI somewhere already on the list above.

Detection has a 15 second cap per probe. A shell profile that takes longer than that to load makes the agent look missing even when it is installed.

## Installed, detected, still refusing

Detection and authentication are separate problems. Métis finds the binary; signing in is between you and the agent's vendor.

Claude Code reports it clearly: "Claude CLI is not authenticated. Run `claude auth login` in your terminal." Pi reports "Pi CLI exited without agent output" when it starts but never streams anything, which usually means its own setup is incomplete. Antigravity CLI needs its own install and sign-in before Métis can drive it.

## Recovery

1. Install or repair the CLI and confirm `--version` answers in a terminal.
2. Make it resolvable from a login shell: `zsh -lc 'command -v claude'`.
3. Restart Métis so detection runs again.
4. While you wait, switch the **AI target** to a model provider. Those need no local binary at all: see [Set up AI models](/guides/configure-ai-models).

---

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

---

# Model provider errors

Generated from `site/troubleshooting/model-provider-connection.md` for the docs route `/troubleshooting/model-provider-connection`.

# Model provider errors

## The symptom

**Test model** does not answer with "Connection works. The model replied successfully." Instead you get a message, and the message tells you which of four things went wrong: the URL, the key, the model id, or the provider itself.

## Read the message

| Message | What it means |
| --- | --- |
| `Custom API providers need a base URL.` | An OpenAI-compatible entry with no endpoint. Métis fills defaults for known providers only. |
| `Environment variable {name} is not set for this AI provider.` | Storage is set to **Read from env var** and that variable is empty in the process and in your login shell. |
| `No local API key is saved for {provider}.` | Storage is set to **Save locally in Métis** and nothing was saved. Enter the key again. |
| `AI provider returned {status}: ...` | The endpoint answered and rejected the call. The provider's own body follows, truncated at 600 characters. |
| `AI provider request failed: ...` | The request never completed. Wrong host, wrong port, or nothing listening. |
| `AI provider response did not include assistant text.` | A 200 with no usable content, usually a model id the endpoint does not serve. |

A 401 or 403 inside `AI provider returned` is a key problem. A 404 is almost always the **Model ID** field. Requests give up after 120 seconds.

## Fix it by field

**Base URL.** Métis appends `/chat/completions` (or `/messages` for Anthropic) to exactly what you typed, so the API prefix has to be there: `http://127.0.0.1:11434/v1` works for Ollama and `http://127.0.0.1:11434` fails. For Ollama, `http://localhost` is rewritten to `http://127.0.0.1` before sending, which is the address your server log will show. Ollama and LM Studio only answer on loopback while you have them running, so `AI provider request failed` from a local entry usually means the server is not started.

**Model ID.** It has to match a model the endpoint serves for you. Locally, compare it with `ollama list`; a model you never pulled comes back as the server's own rejection. On hosted APIs access is per account, so a model the vendor documents can still be closed to your key. A 404 inside `AI provider returned` points here.

**Key.** A 401 or 403 points here. Check the storage choice first: **Read from env var** looks in the app's environment and your login shell, **Save locally in Métis** reads `ai-provider-secrets.json` from the app config directory, which is written with owner-only permissions. Keys never go into vault settings, so none of this ends up in a commit.

**Provider.** The kind decides the request shape. An Anthropic key on an entry set to OpenAI-compatible sends an OpenAI body to an Anthropic endpoint, and the error reads like a bad key. Set the kind to Anthropic and test again.

## After the fix

**Test model** sends a real request, so a pass means URL, key and model all work together.

A working provider still only chats. Its one tool is `create_note`, which adds a file and never edits one. For work that changes existing notes, switch the **AI target** to a local agent ([Ask the AI](/guides/use-ai-panel)).

---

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

---

# Vault won't open

Generated from `site/troubleshooting/vault-not-loading.md` for the docs route `/troubleshooting/vault-not-loading`.

# Vault won't open

Start from the symptom you actually have. The failures below look alike from the outside and have nothing in common underneath.

## "Vault not found" on launch

The status bar says `Vault not found: {path}`, or the welcome screen says "Choose a vault to start. If you had a vault here before, the folder may have moved or been deleted."

Métis remembers vaults by path. Rename `~/Documents/sumi` to `~/Documents/sumi-advocacia` and the old entry points at nothing.

Check the path exists and is a folder. The scanner is blunt about both cases: `Vault path does not exist: {path}` and `Vault path is not a directory: {path}`. If the folder moved, open it again from the vault menu and remove the stale entry with **Remove vault**, which only drops it from Métis's list and never deletes files.

Métis also needs read access to the folder. If the path exists in Finder but Métis reports it as unavailable, grant the app access to that location and try again.

## The vault opens but notes are missing

Two filters are doing this, and both are working as designed.

Files and folders whose names start with `.` are never scanned. A note saved as `.aurora-notes.md` does not exist as far as Métis is concerned.

Files ignored by Git are hidden by default. **Hide files and folders ignored by Git** is on out of the box, described as "Keeps generated and local-only vault files out of notes, search, quick open, and folders." If a whole folder went missing from the note list, check your `.gitignore` first. Run **Toggle Gitignored Files Visibility** from the command palette to see them again.

## The vault opens but dates and history are wrong

Note dates come from Git. Métis reads the author date of the oldest commit touching a file as the created date and the newest as the modified date. Files with no commit yet fall back to filesystem metadata, which is why a freshly captured note can look older or newer than you expect until it is committed.

If the repository itself is mid-operation, Git answers nothing useful and the dates go blank. Check it from a terminal:

```bash
cd ~/Documents/sumi
git status
```

Finish or abort an interrupted merge or rebase, then reload.

## Recovery, in order

1. **Reload Vault** from the command palette. This rescans the filesystem and rebuilds the derived index.
2. **Repair Vault**, when config files look wrong. It restores a missing `AGENTS.md`, recreates `type.md` and `note.md` if they are gone, migrates any old `is_a` frontmatter to `type`, and makes sure the vault has a `.gitignore`. It answers "Vault repaired".
3. Delete the cache entry. The derived index lives in `~/.metis/cache`, one JSON file per vault named after a hash of its path. Removing the whole folder is safe: it is rebuilt from your files on the next open, and no note content lives there.
4. Open a small throwaway folder as a vault. If that one loads, look for the cause inside the original vault.