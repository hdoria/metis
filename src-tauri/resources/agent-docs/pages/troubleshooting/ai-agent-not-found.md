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