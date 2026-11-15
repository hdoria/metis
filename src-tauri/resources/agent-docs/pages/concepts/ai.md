# AI

Generated from `site/concepts/ai.md` for the docs route `/concepts/ai`.

# AI

Métis talks to AI in two different shapes, and the difference matters because one of them can rewrite your files.

A **local agent** is a CLI you already installed, driven by Métis and given tools that read and write notes on disk. A **model provider** is an HTTP endpoint that answers in chat mode from the context Métis sends it. Both are picked from the same **AI target** menu, which groups them as **Local agents**, **Local models** and **API models**.

## Local agents

Métis knows how to drive eight CLI agents: Claude Code, Codex, GitHub Copilot CLI, OpenCode, Pi, Antigravity CLI, Kiro CLI and Hermes Agent. Each keeps its own sign-in and its own billing. Métis only launches it and normalizes its output into one event stream, so the panel renders text, reasoning and tool calls the same way whatever you picked.

Detection runs in three steps per agent: look the command up on `PATH`, then check a list of known install locations (Homebrew, mise, asdf, nvm, npm, Bun, Scoop and others), then ask your login shell. Settings lists the result under **Recognized local agents** with a version when it found one.

### Permission mode

Permission mode is stored per vault and shown in the panel header.

**Vault Safe** hands the agent file and search tools only. For Claude Code that is exactly `Read`, `Edit`, `MultiEdit`, `Write`, `Glob`, `Grep`, `LS` and `Skill`.

**Power User** adds shell access for agents that support it, which for Claude Code means `Bash` is allowed and pre-approved, for Codex means a workspace-write sandbox, and for Copilot means `--allow-all-tools`.

Changing the mode mid-answer does nothing. Métis toasts "AI permission mode changed to {label}. It will apply to the next message." and keeps the running stream on the old mode.

### Model selection

Two agents report a model catalog. Claude Code exposes the `sonnet`, `opus` and `haiku` aliases. Codex is asked for its own list at startup, with a 15 second cap on the probe. Everything else runs whatever the CLI defaults to.

Picks live in `localStorage` under `metis:ai-agent-model-preferences:v1`, as one map keyed by agent id, so a laptop and a desktop can disagree. **Agent default** deletes the key for that agent and Métis passes no model flag. A saved id that drops out of the catalog is treated the same way: the CLI gets no model and uses its own default.

## What the agent receives

Before each message Métis builds a JSON context snapshot and sends it as the system prompt. It holds the active note with its frontmatter and body, your open tabs, the current note list with its filter, and a vault summary with the type names and the total note count.

Any `[[wikilink]]` you type in the prompt box is resolved and attached as a referenced note. So at Sumi Advocacia, Caio Mendes can ask "which deadlines in [[project-aurora-labor-defense]] land before the partners meeting" and the agent gets that note's content without searching for it.

Long bodies are truncated in the middle. The snapshot marks the cut and tells the agent to call `get_note` when it needs the whole file.

## Model providers

Providers come in seven shapes, each with a default endpoint:

| Provider | Default base URL |
| --- | --- |
| Ollama | `http://127.0.0.1:11434/v1` |
| LM Studio | `http://127.0.0.1:1234/v1` |
| OpenAI | `https://api.openai.com/v1` |
| Anthropic | `https://api.anthropic.com/v1` |
| Gemini | `https://generativelanguage.googleapis.com/v1beta/openai` |
| OpenRouter | `https://openrouter.ai/api/v1` |
| OpenAI-compatible | whatever you type |

Everything except Anthropic is called on `/chat/completions` with an OpenAI-shaped body. Anthropic gets `/messages`. Requests time out after 120 seconds.

API keys never go into vault settings. Pick **Save locally in Métis** and the key lands in `ai-provider-secrets.json` under the app config directory with owner-only permissions, or pick **Read from env var** and name the variable, or pick **No key** for a local server that does not want one.

Chat mode gets exactly one tool. When a vault is open, Métis offers `create_note` to OpenAI-kind providers and to any model whose declared capabilities include tool use. That tool writes a new file and refuses to overwrite an existing one, and it is the only write a chat model can make. Anthropic requests carry no tools at all.

## MCP for outside tools

Métis also runs its own MCP server, so an agent working in your terminal can reach the vault without the Métis window being focused. Twelve tools: `search_notes`, `get_vault_context`, `list_vaults`, `attach_vault`, `clone_vault`, `get_note`, `create_note`, `update_note`, `append_to_note`, `open_note`, `highlight_editor` and `refresh_vault`.

`get_note` returns `mtimeMs`, and `update_note` takes an optional `expectedMtime` so a read-modify-write cycle fails loudly when the file changed underneath it. `open_note`, `highlight_editor` and `refresh_vault` are UI actions pushed to the running app over a local WebSocket, and they go nowhere when Métis is closed.

Nothing outside the vault changes until you click **Connect External AI Tools**. That one confirmation writes a `metis` entry under `mcpServers` in five files:

- `~/.claude.json` and `~/.claude/mcp.json` (Claude Code)
- `~/.gemini/config/mcp_config.json` (Antigravity CLI)
- `~/.cursor/mcp.json` (Cursor)
- `~/.config/mcp/mcp.json` (generic path for other MCP clients)

It also writes OpenCode's `opencode.json`, under the top-level `mcp` map. That file sits in the OS config directory: `~/Library/Application Support/opencode/` on macOS, `$XDG_CONFIG_HOME/opencode/` (usually `~/.config/opencode/`) on Linux and `%APPDATA%\opencode\` on Windows. The same pass removes any old `metis` entry from `~/.gemini/settings.json`.

Running it again rewrites the same entries. **Disconnect** deletes them from every one of those files. Before writing anything, Métis looks for Node.js 18+ or Bun 1+ on `PATH`, because the entry points at that runtime and a missing one would leave every tool with a dead command.

To wire a tool by hand, the setup dialog has **Copy standard config** for `mcpServers` clients and **Copy OpenCode config** for OpenCode.

Agents that can write files should work in a vault you can diff. Commit before a big request and the agent's changes show up as one reviewable change set; see [Git](/concepts/git) and [Commit and push](/guides/commit-and-push).