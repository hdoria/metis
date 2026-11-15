# Docs

Generated from `site/docs.md` for the docs route `/docs`.

<MetisDocsHome />

---

# First launch

Generated from `site/start/first-launch.md` for the docs route `/start/first-launch`.

# First launch

Métis cannot do anything until it knows which folder holds your notes, so the first screen asks. Nothing is created in the background while you decide.

## The three doors

**Get started with a template** asks for a parent folder and builds a `Getting Started` folder inside it. The content comes from a manifest compiled into the app, so it works with the network off. [The starter vault](/start/getting-started-vault) lists what is in it.

**Create empty vault** wants a folder that is missing or empty. Point it at a folder with anything in it and Métis refuses with *Choose an empty folder to create a new vault*. It initializes Git and writes the vault config files, nothing else.

**Open existing vault** takes any folder you already have. Métis reads the `.md` files it finds and leaves the rest alone.

If you skip the template and hit **Get started with a template** later without naming a parent, Métis defaults to `~/Documents/Métis`.

## Where things end up

Helena Sumi keeps the firm's vault at `~/Documents/sumi`. Every note, attachment, type definition and saved view lives under that path, which means a Time Machine backup of `~/Documents` is a backup of the vault.

What does not live there:

| Data | Location |
| --- | --- |
| Registered vaults and the active one | `vaults.json` under `io.github.hdoria.metis` in the OS config directory |
| Settings, zoom, window geometry | the same config directory |
| Scan cache | `~/.metis/cache/<hash>.json`, one file per vault |

Delete the cache and Métis rebuilds it on the next scan. Delete `vaults.json` and you are back to the welcome screen with your notes untouched.

## The AI screen

After the vault opens, one more screen appears while Métis looks for agent CLIs it supports. On Helena's machine it found Claude Code and showed **AI is ready** with the version next to it. On Caio's it found nothing, said **AI setup is optional**, and he pressed **Set up later**. Local models and API providers are configured in Settings whenever you get to them, as the screen itself points out.

## If a vault disappears

Move or delete the folder of the active vault and the next launch shows *Choose a vault to start*, with the missing path named. Métis clears that path from `vaults.json` and does not guess at a replacement. Re-register the folder from its new location and the vault comes back.

If you are about to bring in an existing folder of notes, [Open or create a vault](/start/open-or-create-vault) says what Métis adds to it.

---

# The starter vault

Generated from `site/start/getting-started-vault.md` for the docs route `/start/getting-started-vault`.

# The starter vault

The starter vault is 28 files compiled into the app: 25 Markdown notes, a standalone `sample-report.html`, a saved view in `views/active-projects.yml` and a `.gitignore`. Creating it needs no network and no GitHub account.

## What happens when you create it

Métis writes those files to a temporary folder, runs `git init` on it, clones the result into the folder you picked, then drops every remote from the clone. You get a real Git repository with real history and nothing to push to. Edit, commit, break things.

It then refreshes the vault config files and commits them as `Initialize Metis config files` if anything changed.

## What is inside

Start at **Learn Métis** (`walkthroughs.md`), which points at **Get familiar with Métis**: a checklist of links, each one a real file you can open, change and restore with Git.

The notes cover the parts of the app in order: principles, sidebar, note list, editor, bottom bar, AI. Alongside them sit the ones built for poking at:

- `editor-playground.md`, every block type the rich editor knows.
- `launch-plan-spreadsheet.md`, a note with `_display: sheet` holding values, formulas and a cross-note property reference.
- `project-dashboard.md`, a Markdown note rendering its own frontmatter through a sandboxed HTML block.
- `sample-report.html`, which previews in the app and shows its source in raw mode.

Five type definitions come with it: Project, Person, Topic, Note and Type. `ana-silva.md` is the one example person, there so wikilink practice has a target.

## When you are done with it

Delete the folder. Remove it from the vault list and the files stay on disk; delete the files and the vault is gone. Nothing else in Métis depends on it.

Before you do, `make-it-yours.md` inside the vault is worth two minutes. It is the short tour of theme, language, note width and the three panel layouts.

To sync a vault later, add your own remote. See [Git](/concepts/git).

---

# Install Métis

Generated from `site/start/install.md` for the docs route `/start/install`.

# Install Métis

There is no public download yet. The whiteboard runs on tldraw under an evaluation license, and binary distribution waits on a continued one. Until that is sorted, the only installers are draft release assets on [the repository](https://github.com/hdoria/metis/releases), visible to people with write access.

The release pipeline builds one target: a signed, notarized Apple Silicon app for macOS 11 or later. [Releases and updates](/reference/release-channels) covers what lands on a draft and how an installed copy checks for a new one.

## Build it yourself

You need Node, pnpm, a Rust toolchain (`src-tauri/Cargo.toml` asks for 1.77.2 or newer) and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your system.

```sh
git clone https://github.com/hdoria/metis.git
cd metis
pnpm install --frozen-lockfile
pnpm tauri dev
```

`pnpm tauri dev` builds the native shell and points it at your real filesystem. `pnpm dev` serves the same React UI in a browser against a mock backend instead, which is quicker for working on the interface and no use at all for checking Git, file dialogs or anything else the desktop host owns.

Windows, Linux and Intel macOS compile from source. They get no signed build and no automatic updates, which [Platforms](/reference/supported-platforms) spells out per target.

## Then what

The app opens on a welcome screen and asks which folder to work in. [First launch](/start/first-launch) covers that choice and what Métis writes where.

---

# Open or create a vault

Generated from `site/start/open-or-create-vault.md` for the docs route `/start/open-or-create-vault`.

# Open or create a vault

Sumi Advocacia had three years of case notes in a Dropbox folder before anyone there had heard of Métis. Helena opened that folder as a vault on day one, and nothing in it had to move. A vault is a directory of `.md` files; there is no import step and no required layout.

## What Métis does with the folder

On open it reads every Markdown file. Frontmatter is parsed where there is some, the title comes from the first H1 (or the filename when there is none), and the files themselves are not rewritten. A folder exported from Obsidian, a notes repository cloned from GitHub and a pile of plain `.md` files with no frontmatter all open the same way.

A few files are added when they are missing:

| File | Why |
| --- | --- |
| `type.md`, `note.md` | Definitions for the two types every vault has |
| `AGENTS.md` | Conventions for AI agents working in the folder |
| `CLAUDE.md` | A short pointer to `AGENTS.md` for agents that look for that name |

**Create empty vault** needs a folder that is empty or does not exist. It runs `git init`, writes the same files, and leaves you where an opened folder would be, minus the notes.

Taking a vault off the list in Métis leaves the folder and its files alone.

## Git, if you want it

Everything in the app (editing, search, the Inbox, views) works on a folder that is not a repository. I would still turn Git on for anything you care about: it is what gives you history, diffs, restore and a second copy on a remote you control. Métis initializes it only when you ask.

It declines in two places:

- **A broad personal folder** such as `Desktop`, `Documents` or `Downloads` that does not look like a vault. Métis suggests making a dedicated subfolder, since a repository over all of `Documents` is rarely what anyone meant.
- **A folder already inside a Git work tree.** Métis uses the parent repository and does not nest a second one.

## Two vaults side by side

Helena keeps client matters in `~/Documents/sumi` and her own articles on legal writing in a separate folder. They stay separate vaults, and she can still see both at once.

1. Register each folder as a vault.
2. In Settings, **Vaults**, turn on **Use multiple vaults at the same time** (marked experimental).
3. Use the vault menu at the bottom left to choose which vaults are included.

Included vaults share search, quick open, note lists and wikilinks. Each one has its own **Name**, **Label**, **Slug** and **Color** under **Manage vaults**, and the slug is what links use across the boundary: if her writing vault's slug is `writing`, then `[[writing/legal-writing-notes]]` from a matter note reaches it, while `[[project-lins-estate]]` stays in the firm vault.

Git does not cross that line. Status, commits, pull and push always act on the repository of the selected vault, since a commit only means something inside one repository.

---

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

---

# Editor

Generated from `site/concepts/editor.md` for the docs route `/concepts/editor`.

# Editor

Every note opens in the rich editor. `Cmd+\` (**Toggle Raw Editor**) flips the same note to its Markdown source and back. There is one file under both views, so you can switch halfway through a paragraph and lose nothing.

## Writing

Most of the editor sits behind `/`. The slash menu inserts headings one through six, bulleted, numbered and checklist lists, collapsible headings and lists, quotes, dividers, code blocks, tables, math, Mermaid diagrams, whiteboards, HTML blocks, images, audio, video, file attachments and emoji. **Date**, **Time** and **Date and time** stamp the current moment into the line.

Thirteen callout flavors are available, from Info and Warning to Question and Todo. You edit a callout where it sits, because the editor has no separate preview mode.

Select text and pick one of five highlight colors. The highlight is written into the Markdown in a form other tools can read, so it survives a trip through Git or another editor.

Select a heading or list item as a block and press `Cmd+Enter` to fold it. Folding is a view state and the file does not change. When a block selection includes a folded heading, moving, copying or deleting it takes the hidden children along.

Shortcuts for all of this are in [Use the rich editor](/guides/use-rich-editor).

## Long notes

*Weekly deadline review* runs to a few screens at Sumi Advocacia. `Cmd+Shift+T` opens its table of contents: an outline of the note's headings, one collapsible level per heading depth. A note without headings gets a short message there.

Width is the other control for long material. Settings has **Default note width** (normal or wide), and the editor toolbar overrides it for one note by writing `_width` into that note's frontmatter. Wide suits tables, sheets and diagrams. Normal width is easier to read for prose.

## HTML blocks

A fence opened with ```` ```html ```` renders as a sandboxed preview. The sanitizer strips frames, embedded objects, remote stylesheets and form submissions, and the preview refuses network requests. Inline scripts run only when the fence carries `scripts="sandboxed"`.

Inside the block, `{{...}}` reads from the vault. It can pull a property from this note or another one, a cell from a sheet note, one raw line from a note body, or a `json(...)` payload meant for a script.

The *Padaria Aurora* matter note uses one to print its hearing date and status above the case summary, read straight from the note's frontmatter. The preview toolbar has **Edit source**, **Copy source**, **Open raw editor** and **Reset height**, plus a drag handle for resizing.

Workflow: [Use HTML blocks](/guides/use-html-blocks). Syntax: [Vault expressions](/reference/vault-expressions).

## Raw source

Open the raw editor when the exact characters matter: a frontmatter fix, Markdown the rich editor cannot parse, a find-and-replace you want to see.

It parses the frontmatter as you type and flags YAML that will not load. Where it can, it names the cause, for example a tab used as indentation or a missing closing `---`. You can still save a note in that state; the warning only makes sure you know.

---

# Files and media

Generated from `site/concepts/files-and-media.md` for the docs route `/concepts/files-and-media`.

# Files and media

The Aurora matter folder at Sumi Advocacia holds more than notes: the initial filing as a PDF, a phone photo of a signed page, a recorded client call, a `.docx` from opposing counsel. Métis keeps all of it as ordinary files in the vault folder and commits them with everything else.

## What opens inside Métis

| Kind | Formats |
| --- | --- |
| Images | PNG, JPEG, WebP, AVIF, SVG, GIF, TIFF and similar |
| Documents | PDF |
| Audio | MP3, WAV, FLAC, M4A, OGG, Opus |
| Video | MP4, MOV, WebM, M4V, OGV |
| Web pages | `.html`, `.htm` |

For everything else the viewer says **Preview unavailable** and gives you **Open in Default App**, so the opposing counsel's `.docx` opens in Word. [Use media previews](/guides/use-media-previews) walks through the viewer.

A standalone HTML file is sanitized before it renders. Its stylesheets, images and fonts load as long as their paths stay inside the vault, which is enough for an exported court report to look like itself. Scripts, network requests, frames and form submissions are all blocked, and the sanitizer removes `base`, `embed`, `form`, `frame`, `iframe`, `input`, `meta`, `object`, `script`, `select` and `textarea` elements outright. To edit the page, switch to raw mode. To run it, use a browser.

## Getting files in

Drop or paste an image into a note and Métis saves it to `attachments/` in the vault, then links it with a relative path. Note and image move together, to another machine or into another Markdown editor.

Copying a chunk of a web page works in two steps. The text is in the note at once. Each remote image in it downloads to `attachments/` in the background, and its link switches to the local copy when the download finishes. If one fails, the remote URL stays in the note for you to keep or delete.

## Diagrams and boards kept as text

A Mermaid fence renders as a diagram in the editor and stays text in the file:

````md
```mermaid
flowchart LR
  Intake --> Conflict_check --> Engagement_letter --> Matter_opened
```
````

When the firm adds a step to its intake procedure, the Git diff shows one changed line. A screenshot of the same flowchart would show a changed binary.

Whiteboards use tldraw. Each board is saved in the note body as a ```` ```tldraw ```` fence with a JSON snapshot inside and the board id and height as fence attributes. The board commits with its note and syncs with the vault, and no sidecar database is involved. The cost is size: a busy board is a long JSON line inside your Markdown. I accept that to get a board I can version.

## Keeping the lists clean

Settings → **All Notes visibility** has **Show PDFs**, **Show Images** and **Show Unsupported Files**. Each one changes the All Notes list only. The folder tree keeps showing every file where it lives.

In a Git vault, **Hide files and folders ignored by Git** takes everything `.gitignore` matches out of notes, search, quick open and the folder tree. `.DS_Store`, build output and scratch files stay on disk and stop showing up as content.

---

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

---

# Inbox

Generated from `site/concepts/inbox.md` for the docs route `/concepts/inbox`.

# Inbox

The Inbox is every Markdown note in the vault without `_organized: true` in its frontmatter. Archived notes and type definitions are excluded. That is the entire mechanism.

A note arrives unorganized, which means capture never has to be a decision. Caio takes a phone call, hits `Cmd+N`, types what the client said, and moves on. The structure happens later.

## What you see

Métis opens on the Inbox by default. It sorts newest first and has three date filters: **Week**, **Month** and **All**, keyed off when each note was created. When nothing is left you get **All notes are organized**.

`Cmd+E` is **Toggle Organized**. Hold `Shift` or `Cmd` to select several notes in the list and `Cmd+E` clears them in one go. The editor toolbar has the same action under **Set note as organized**.

Turn on **Auto-advance to next Inbox item** in Settings and organizing a note opens the next one immediately, which is the right setting for working through a backlog and the wrong one for stopping to think.

## Processing a note

Organized means whatever your vault needs it to mean. Take Caio's call note from this morning. He links it to the matter with `belongs_to: "[[project-aurora-labor-defense]]"` so it shows up from the matter and not only from search. He sets `type` to Note, since a call is not a new matter. He replaces *Untitled* with *Call with Aurora, 14:30*, adds the hearing date the client mentioned, and presses `Cmd+E`.

Notice what he skipped: picking a folder. Most notes never need one, because [types](/concepts/types) and [relationships](/concepts/relationships) already say where a note belongs.

## If you do not want it

The whole workflow is one setting. Turn off **Organize notes explicitly** in Settings under **Workflow** and the Inbox section disappears, the organized toggle goes away, and Métis opens on All Notes instead. Notes keep whatever `_organized` value they already had, so turning it back on restores the same queue.

I leave it on. A list of things I have not dealt with yet is more useful to me than a tidy list of everything.

[Capture a note](/guides/capture-a-note) and [Organize the Inbox](/guides/organize-inbox) cover the day-to-day.

---

# Notes

Generated from `site/concepts/notes.md` for the docs route `/concepts/notes`.

# Notes

Each note is one `.md` file. Structured facts go in YAML frontmatter at the top, thinking goes in Markdown below. Here is a matter note from the Sumi Advocacia vault:

```md
---
type: Project
status: Active
belongs_to:
  - "[[area-litigation]]"
related_to:
  - "[[person-caio-mendes]]"
url: https://pje.trt2.jus.br/
---

# Padaria Aurora labor claim

Former delivery driver, claim filed 2026-02. Caio owns the deadline calendar
for this one. Defense argument hangs on the timesheet exports.
```

## The filename is the identity

On disk that note is `project-aurora-labor-defense.md`, and the filename is what everything else holds on to. Git tracks it. Wikilinks resolve against it. Editing the heading leaves it alone. Keep filenames lowercase and boring. When you do rename one from Métis, it rewrites the matching wikilinks in the other Markdown files of the vault, and a rename done in Finder gets no such help.

The breadcrumb bar shows the filename with two actions. **Rename filename** takes any new name. **Rename the file to match the title** copies the current heading into the filename when the heading has become the better name.

A brand-new untitled note is the exception: it renames itself from its first H1 once that heading holds real text. Settings → **Titles & Filenames** → **Auto-rename untitled notes from first H1** turns that off.

## The title is what you read

The filename can stay `project-aurora-labor-defense.md` while every list says *Padaria Aurora labor claim*. Métis picks the display title from the first source that answers:

1. An H1 on the first non-empty line after the frontmatter.
2. A `title:` field in frontmatter. Older vaults use it and Métis still reads it; new notes do not need it.
3. The filename, hyphens turned into spaces and each word capitalized, so *Project Aurora Labor Defense*.

You see that title in tabs and window titles, the note list, search, the relationship pickers and the `[[` autocomplete.

## Links

Type `[[` in the body or in a frontmatter value and autocomplete opens. A link resolves by filename stem, by title, or by anything in the target's `aliases` list. `[[project-lins-estate|the Lins inventory]]` shows your own words in the sentence.

Where the link sits changes what it means. In the body it is a reference inside your prose. In frontmatter it is a relationship that navigation and filters use, covered in [Relationships](/concepts/relationships).

## Sheet notes

Add `_display: sheet` to the frontmatter and the note opens as a grid, with its cells kept in the body. `type` still applies, so *Sumi caseload plan* can stay a plain `Note` that happens to render as a spreadsheet. More in [Spreadsheets](/concepts/spreadsheets).

---

# Properties

Generated from `site/concepts/properties.md` for the docs route `/concepts/properties`.

# Properties

A property is a frontmatter field Métis knows how to show, filter and edit. `status: Active` is a property. So is `hearing_date: 2026-04-14`. The file stays plain YAML either way.

## The panel

`Cmd+Shift+I` is **Toggle Properties Panel**. A note with no frontmatter shows **This note has no properties yet** and an **Initialize properties** button that writes the block for you.

Inside, each field gets an editor matched to its kind. **Add property** and **Delete property** do what they say. **Value type** picks how a field is edited and rendered:

| Value type | Behavior |
| --- | --- |
| Text | Free-form string |
| Tags | List, one chip per item |
| Number | Numeric input |
| Boolean | Yes or no |
| Status | Chip with a color you can set |
| Date | Date picker |
| URL | Link, clickable |
| Color | Color swatch |

That choice is remembered per vault, so once Lívia marks `invoice_total` as a Number it stays a Number across every billing note.

## Fields Métis writes for itself

Keys that start with `_` hold app state. They are plain YAML you can read in any editor, and the properties panel leaves them out of the editable list. Grouped by what they control:

- Look and placement: `_icon`, `_sidebar_label`, `_width`, `_display`
- Order: `_order`, `_sort`, `_favorite_index`
- Flags: `_archived`, `_favorite`, `_organized`
- Columns and pins: `_list_properties_display`, `_pinned_properties`

The one you will edit on purpose is `_list_properties_display`. Set it on a type definition and it picks the columns that note-list rows show for every note of that type. With `status` and `hearing_date` on the Project type, Caio can scan every open matter's next hearing from the list. A saved view can still bring its own column set.

## Quick adds

When a note lacks them, the panel offers one-click buttons for **Status**, **Date**, **URL** and **Icon**, each with its editor already attached. Nothing in the file format treats these four as special. Relationship fields get the same treatment for `belongs_to`, `related_to` and `has`, explained in [Relationships](/concepts/relationships).

## Using a property somewhere else

An HTML block on Lívia's billing dashboard can print values from any note:

```html
<h2>{{upper([[project-lins-estate]].status)}}</h2>
<p>Next hearing: {{formatDate([[project-aurora-labor-defense]].hearing_date, "short")}}</p>
<p>Owner: {{default(owner, "Unassigned")}}</p>
```

In a sheet note, `=[[project-lins-estate]].status` puts the Lins matter's status in a cell. The full HTML syntax is in [Vault expressions](/reference/vault-expressions); cell formulas are in [Spreadsheet formulas](/reference/spreadsheet-functions).

## Colliding keys

If two keys normalize to the same field, say `belongs to` and `belongs_to`, the panel shows **Colliding properties** and a link into the raw editor. It will not pick one for you. Fix the YAML by hand and the warning goes away.

---

# Relationships

Generated from `site/concepts/relationships.md` for the docs route `/concepts/relationships`.

# Relationships

A relationship is a frontmatter field whose value contains wikilinks. That is the whole rule. Métis does not keep a separate link table, and there is no schema to register a relationship in before you use it.

```yaml
---
type: Project
status: Active
belongs_to:
  - "[[area-litigation]]"
related_to:
  - "[[person-bianca-torres]]"
  - "[[project-lins-estate]]"
blocked_by:
  - "[[procedure-new-client-intake]]"
---
```

Four fields there, four relationships. A field can hold one link or a list.

## The three Métis knows by name

`belongs_to`, `related_to` and `has` are recognized, and so is any field starting with `has_` (`has_filings`, `has_hearings`). Everything else, `blocked_by` included, is a custom relationship. Custom fields behave the same way; they just do not get a named inverse.

## Inverses come for free

Write the link once and the other note shows it from its side. You never hand-maintain a reverse link.

| Field on note A pointing at B | What B shows |
| --- | --- |
| `belongs_to` | **Children** |
| `related_to` | **Referenced by** |
| `belongs_to` or `related_to` from an Event | **Events** |
| any custom field, say `blocked_by` | **← Blocked by** |

So `area-litigation.md` lists Aurora and Vale Norte under **Children** without a word of frontmatter of its own. And *Partners meeting 2026-03-02*, being an Event, shows up under **Events** on every note it points at, which is what you want from a calendar entry.

The properties panel orders those groups the same way every time: Children, Events, Referenced by, then custom labels alphabetically.

## Body links are a different thing

A `[[wikilink]]` in a paragraph is a reference. It appears under **Backlinks** in the properties panel, with the sentence around it for context, and it stays out of filters and relationship navigation.

Helena writes `[[person-bianca-torres]]` in a paragraph when Bianca happened to take a call. When Bianca takes over the Lins inventory, Helena adds `related_to: "[[person-bianca-torres]]"` to the matter's frontmatter, and from then on a view can filter the firm's matters by Bianca.

## Neighborhood

The editor toolbar has **Open note's neighborhood**, which turns the note list into the graph around the current note. Both directions, outgoing and inverse. Escape takes you back where you were.

[Use wikilinks](/guides/use-wikilinks) covers link syntax and resolution.

---

# Spreadsheets

Generated from `site/concepts/spreadsheets.md` for the docs route `/concepts/spreadsheets`.

# Spreadsheets

A sheet note is a normal note whose frontmatter carries `_display: sheet`. Métis opens it in a grid. `type` keeps doing its usual job, so the same note can be a `Project` and a spreadsheet at once.

The file on disk stays Markdown: YAML frontmatter on top, a CSV body underneath, and the grid's presentation state parked under a `_sheet` key inside that frontmatter.

## Why the grid lives in CSV

Storing a workbook binary would have been less work. I went with CSV because a binary breaks the promises the rest of the vault makes. `git diff` stops being readable, an agent can no longer touch a row without a spreadsheet library, and the file becomes unreadable the day the app stops running.

That choice costs you things. No charts, no pivot tables, no second tab inside one file, and cell formatting has to live in frontmatter, away from the cell it styles. I took the trade.

## One note, one grid

Each sheet note holds exactly one grid. When Sumi Advocacia wants fees by month and a separate roster of who leads which matter, that is two notes:

- `sumi-caseload-plan.md`
- `sumi-fee-schedule.md`

Formulas in one note read cells from the other, so splitting a model costs one wikilink. Both files stay small, and both show up in the graph like any other note.

## IronCalc does the arithmetic

Evaluation runs on IronCalc, compiled into the app. Métis parses the CSV body into a workbook, asks IronCalc for values, then writes the cell inputs back out as CSV. IronCalc aims at Excel-compatible formulas, and 195 of its functions are wired into Métis's formula autocomplete.

On top of that, Métis resolves three kinds of reference into the rest of the vault:

```txt
=[[sumi-fee-schedule]].C4
=[[project-aurora-labor-defense]].status
=[[partners-meeting-2026-03-02]].3
```

A cell address after the dot reads one cell. A property name reads frontmatter. A number reads one raw body line. Métis follows those chains four levels deep, then stops; anything missing or ambiguous comes back as `#N/A`.

## Cells can hold links

A cell that does not start with `=` keeps whatever text you type, wikilinks included:

```csv
Matter,Lead,Deadlines
[[project-vale-norte-contract]],[[person-rafael-okada]],[[person-caio-mendes]]
[[project-lins-estate]],[[person-bianca-torres]],[[person-caio-mendes]]
```

Métis renders those as note links while the cell sits idle, and shows the raw `[[...]]` again as soon as you edit it.

## Where to go from here

To build a sheet, start with [Use spreadsheets](/guides/use-spreadsheets). When you need to know exactly what lands in the file, [Spreadsheet file format](/reference/spreadsheet-format) has it. Every function in the autocomplete is listed in [Spreadsheet formulas](/reference/spreadsheet-functions), and HTML blocks read the same `[[note]].field` targets as described in [Vault expressions](/reference/vault-expressions).

---

# Types

Generated from `site/concepts/types.md` for the docs route `/concepts/types`.

# Types

A note's type is one frontmatter line:

```yaml
type: Project
```

At Sumi Advocacia a client matter is a Project, everyone in the firm is a Person, the weekly deadline review is a Procedure, on-time filings is a Measure and 26q1 is a Quarter. The sidebar groups by type. So do the note-list columns, new-note templates and view filters.

Only that line assigns a type. Métis never reads one from a path, so dragging `project-lins-estate.md` into `archive/` leaves it a Project.

## Type definitions

A type definition is a regular note with `type: Type` in its frontmatter. Its H1 is the type name, matched case-insensitively. Nothing else marks it as special, so a definition works wherever it sits in the vault. **New Type** creates one at the vault root:

```md
---
type: Type
_icon: scales
_color: blue
_sidebar_label: Matters
_order: 10
_sort: "property:hearing_date:asc"
---

# Project
```

`_icon` takes a Phosphor icon name in kebab-case (`scales`, `briefcase`, `user-circle`). An unknown name shows a plain file icon. `_sort` takes `modified`, `created`, `title`, `status` or `property:<field>`, each with `:asc` or `:desc`. `visible: false` keeps a type out of the sidebar, which is what the built-in Type definition does with itself.

With **Pluralize type names in sidebar** on (a Settings toggle for all types), the sidebar shows *Projects* for Project. A `_sidebar_label` on the definition always wins, which is how Project becomes *Matters* above.

## What a new note starts with

A new note copies two things from its type definition: a body template and default property values.

### Body template

The simplest template is the definition's own body. Write a checklist or a few `##` headings under `# Project` and new matters open with them. Métis looks for template-like lines (a `##` subheading, a `- [ ]` checkbox or a template field) and, when it finds one, copies the body. A definition body that is only prose counts as a description of the type and is not copied.

To keep the description and the template apart, put the template in the `template` field:

```yaml
template: |
  ## Facts

  ## Deadlines

  ## Next step
```

### Property defaults

Any ordinary frontmatter field on a type definition becomes the starting value for new notes of that type. Give the Project type `status: Active` and every new matter opens active. A relationship field works the same way, so `belongs_to: "[[area-litigation]]"` on the type puts every new matter under Litigation.

Only fields with an actual value carry over. Underscore keys and type metadata are excluded too, so `_icon: scales` styles the type without being copied into every Project.

## Why I group by type

Folders still work, and many vaults show up with a tree already in place. I reach for types first anyway. A path such as `clients/aurora/notes/` records where a file sits and goes stale when the client relationship changes. `project-aurora-labor-defense.md` with `type: Project`, `belongs_to` Litigation and `related_to` Caio Mendes records what the note is and who it touches, wherever the file ends up.

[Create types](/guides/create-types) walks through building one.

---

# Vaults

Generated from `site/concepts/vaults.md` for the docs route `/concepts/vaults`.

# Vaults

The folder is the database. Every note, every type definition, every saved view is a file you can open in another editor, grep from a terminal and diff in Git. The app holds a cache of that folder, and the cache is always the copy that loses an argument.

## What lives in the folder

Sumi Advocacia's vault sits at `~/Documents/sumi` and looks like this from the shell:

```
sumi/
  AGENTS.md
  project-aurora-labor-defense.md
  person-helena-sumi.md
  procedure-weekly-deadline-review.md
  project.md
  person.md
  attachments/
    aurora-initial-filing.pdf
  views/
    open-matters.yml
```

Notes are Markdown with YAML frontmatter. Type definitions are notes too, with `type: Type` in their frontmatter. Saved views are YAML files in `views/`. Attachments are ordinary files. There is no hidden sidecar database holding the real version of any of it. Git is optional on top: a plain folder opens as a vault, and turning Git on adds history and sync ([Git](/concepts/git)).

## What lives outside it

Métis keeps a scan cache at `~/.metis/cache/`, one JSON file per vault, named by a hash of the vault path. Settings, window geometry, zoom and the list of registered vaults go in the OS config directory under `io.github.hdoria.metis`.

Where a setting goes depends on who needs it. If Rafael opens the same `sumi` folder on his own laptop, he gets the type icons, colors and sidebar order, the saved views in `views/`, each type's pinned properties and the conventions in `AGENTS.md`, because those are files in the vault. He does not get Helena's zoom level, window size, theme, language, default AI target or recent-vault list. Those stay in her app config.

Delete `~/.metis/cache` and the next scan rebuilds it. There is nothing in there you would miss.

## Why I keep it this way

A law firm has to hand files over. Discovery, a new partner, a client who wants their matter file. Any app that owns the storage format puts an export step between you and that obligation, and export steps rot.

The cost is real. Métis has to rescan the folder when something changes underneath it, resolve conflicts the way Git resolves them, and accept that a note edited in another editor may be malformed when it comes back. That tradeoff is worth it.

## More than one vault

Métis can load several registered vaults into one graph. The setting is experimental, lives in Settings under **Vaults**, and [Open or create a vault](/start/open-or-create-vault) has the details on slugs, cross-vault links and which operations stay scoped to a single repository.

---

# Build custom views

Generated from `site/guides/build-custom-views.md` for the docs route `/guides/build-custom-views`.

# Build custom views

A view is a question you ask often enough that you want it on the sidebar. Métis stores each one as a YAML file in `views/` inside the vault, so views travel with the notes and go through Git like everything else.

## Write the question first

Before you touch the dialog, write the sentence the view answers. For Sumi Advocacia:

- Which matters are still open? (`type` equals `Project`, `status` not `Closed`)
- What is waiting on Caio for the Weekly deadline review? (`belongs_to` contains `procedure-weekly-deadline-review`)
- Which clause notes has nobody reviewed since the Vale Norte filing? (`reviewed_on` before a date)

A view that tries to answer three questions at once answers none of them well. Make a second view.

## Create one in the app

Click `+` on the **VIEWS** header in the sidebar (**Create view**). Name it, build the conditions, save. Right-click an existing view for **Edit view**, **Customize icon & color…** and **Delete view**. Double-click or press `F2` to rename it, which changes the display name and leaves the filename alone.

The builder gives you AND/OR groups: **Match all conditions** or **Match any condition**, plus **Add filter** and **Add group** for nesting. Eight operators are offered there: equals, does not equal, contains, does not contain, is empty, is not empty, before, after. There is a `.*` toggle per condition that treats your value as a case-insensitive regular expression.

Sorting and visible columns are not in that dialog. You set them from the note list once the view is selected, through the column picker (**Customize Active matters columns**) and the sort control. Both write back into the view file. Saving the view from the dialog afterwards clears the stored sort, so set sort last.

## The file

```yaml
name: Active matters
icon: gavel
color: blue
sort: "modified:desc"
listPropertiesDisplay:
  - status
  - belongs_to
filters:
  all:
    - field: type
      op: equals
      value: Project
    - any:
        - field: status
          op: equals
          value: Intake
        - field: status
          op: equals
          value: Litigation
```

`name` and `filters` are required. `filters` must hold exactly one `all` or `any` group at the root, and a group's children can be conditions or further groups with no depth limit. `order` controls the sidebar position. The filename has to end in `.yml`, and Métis derives it from the name when it creates the file (`active-matters.yml`).

Hand-editing gets you two operators the dialog does not offer, `any_of` and `none_of`, which take a YAML list:

```yaml
filters:
  all:
    - field: status
      op: any_of
      value: [Intake, Litigation, Appeal]
```

A view file Métis cannot parse is skipped quietly. It will not appear in the sidebar and no error is shown, so check the file when a view goes missing.

## Fields you can filter on

Built in: `type`, `status`, `title`, `filename`, `archived`, `favorite`, and `body` (the note snippet, not the whole file). Every other field name is matched against relationship keys first, then frontmatter property keys, which is how `belongs_to` and `reviewed_on` work. An unknown field behaves as empty.

List values, including multi-target relationships, are tested element by element, so `contains` on `related_to` matches when any target matches.

Archived notes are left out unless a condition mentions `archived`. Only Markdown notes are considered.

## Dates that keep moving

`before` and `after` accept relative values that resolve when the view runs:

- `today`, `yesterday`, `tomorrow`
- `3 days ago`, `one week ago`, `two months ago`
- `in 2 weeks`, `in 30 days`
- An absolute `2026-03-02`

So "contracts nobody has looked at since the quarter started" is `field: reviewed_on`, `op: before`, `value: one month ago`, and it stays true next month without editing. The value input in the dialog previews what it resolves to, and says so when it does not recognize the text.

Dates come from frontmatter properties you maintain, such as `hearing_date` or `reviewed_on`. There is no built-in filter field for file modification time, so a view cannot ask "changed this week" on its own.

More detail in [View Filters](/reference/view-filters), and [file layout](/reference/file-layout) for where `views/` sits in the vault.

---

# Capture a note

Generated from `site/guides/capture-a-note.md` for the docs route `/guides/capture-a-note`.

# Capture a note

Capture has one job: get the thought into the vault before you lose it. Filing it is a separate job, and it happens later during Inbox review.

## Press the shortcut and type

`Cmd+N` on macOS, `Ctrl+N` on Windows and Linux. Métis writes the file immediately at the vault root with a placeholder name like `untitled-note-1775839204.md`, opens it, and leaves an empty `# ` heading at the top.

Type the title into that heading. With **Auto-rename untitled notes from first H1** enabled (Settings, **Titles & Filenames**), the filename follows the heading as soon as it becomes a real title, so the placeholder name becomes `aurora-hearing-moved-to-14-april.md`. Turn the setting off and the file keeps its placeholder name until you rename it from the breadcrumb bar.

You never save. Métis writes the file 1.5 seconds after you stop typing, and `Cmd+S` forces it sooner.

## What a real capture looks like

Caio Mendes is reviewing deadlines at Sumi Advocacia when the court clerk calls. He presses `Cmd+N` and types:

```md
# Aurora hearing moved to 14 April

Clerk called. Helena needs to know before Friday.
Check the collision with the Vale Norte filing deadline.
```

No `type` and no relationships. That is a finished capture. The note shows up in the Inbox and waits there until he gets to it.

## Variations worth knowing

- With a folder selected in the sidebar, **Create New Note in Current Folder** from the command palette puts the new file in that folder. Without a selection it goes to the vault root.
- When the kind of note is already obvious, run **New Person** or **New Project** (one command per type in your vault). The note is created with that `type` already set, plus the placeholders, property defaults and body template its Type document declares.
- Quick Open (`Cmd+P`) doubles as capture: type a title, and when nothing matches you get **Create note "Lívia Prado"**.

## Structure now or structure later

My test is whether I would have to stop and think. A new opposing counsel is obviously `type: Person`, and a note about the Aurora hearing obviously has `belongs_to: "[[project-aurora-labor-defense]]"`, so typing those takes two seconds. Anything that needs a decision waits.

During a phone call is exactly when people invent a third type that means the same as two existing ones. The decision is cheaper in [Organize the Inbox](/guides/organize-inbox), with the whole week's captures in front of you.

---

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

---

# Set up AI models

Generated from `site/guides/configure-ai-models.md` for the docs route `/guides/configure-ai-models`.

# Set up AI models

A model provider gives you chat over your notes. It reads the context Métis sends and answers; at most it can create one new note. If you want something that edits existing files or runs commands, set up a local agent instead (see [AI](/concepts/ai) for where that line sits).

All of this lives in Settings, under **Model providers**.

## Example: Claude for the whole firm

Bianca wants every new chat at Sumi Advocacia to go to Anthropic, with the key kept out of the vault.

1. Click **Add API model** and pick Anthropic as the **Provider**. The endpoint and the variable name `ANTHROPIC_API_KEY` fill in.
2. Type a **Name** that will make sense in the target menu, like "Claude (firm)", and a **Model ID** her account can call.
3. Set **API key storage** to **Read from env var**, and export `ANTHROPIC_API_KEY` in her shell profile.
4. Press **Test model**. A working setup answers "Connection works. The model replied successfully."
5. Choose the entry as **Default AI target**.

From then on every new chat starts on that model. For a single conversation, the **AI target** menu in the AI panel overrides the default.

## Providers

| Provider | Button | Base URL | Key variable |
| --- | --- | --- | --- |
| Anthropic | **Add API model** | filled in | `ANTHROPIC_API_KEY` |
| OpenAI | **Add API model** | filled in | `OPENAI_API_KEY` |
| Gemini | **Add API model** | filled in | `GEMINI_API_KEY` |
| OpenRouter | **Add API model** | filled in | `OPENROUTER_API_KEY` |
| OpenAI-compatible | **Add API model** | you type it | your choice |
| Ollama | **Add local model** | `http://127.0.0.1:11434/v1` | usually none |
| LM Studio | **Add local model** | `http://127.0.0.1:1234/v1` | usually none |

An OpenAI-compatible entry with an empty base URL fails with "Custom API providers need a base URL." For Ollama and LM Studio, the **Model ID** has to be one the server already has, such as `llama3.2`.

## Three places for a key

| **API key storage** | Where the key is |
| --- | --- |
| **Read from env var** | Nowhere on disk that Métis owns. It reads the named variable from its own environment or your login shell. If it is unset: "Environment variable {name} is not set for this AI provider." |
| **Save locally in Métis** | `ai-provider-secrets.json` in the app config folder, readable only by your user account. |
| **No key** | Nothing. Right for most local servers. |

In no case does the key go into vault settings, which means it cannot reach Git by accident. I prefer the env var: the same key then works for other tools on the machine, and rotating it is a shell edit.

## When the test fails

**Test model** makes a real call. On failure it shows the provider's reply (cut short when long), and that reply usually tells a bad key apart from a model ID the account cannot use. [Model provider errors](/troubleshooting/model-provider-connection) lists the usual suspects.

What Métis sends, in case you are reading server logs:

- Anthropic gets `/messages`, with a 4096-token output cap unless the model entry sets its own. Everyone else gets `/chat/completions`.
- Requests time out after 120 seconds.
- For Ollama, a base URL starting `http://localhost` is sent to `http://127.0.0.1` instead.
- If the model entry says it supports tools, the request includes exactly one, `create_note`. That is how "draft an intake note for the Lins family inventory" ends with a file in the vault and not a block of text to paste.

---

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

---

# Create types

Generated from `site/guides/create-types.md` for the docs route `/guides/create-types`.

# Create types

A type is an ordinary note whose frontmatter says `type: Type`. Its title is the type name, and every note carrying `type: Project` belongs to the Project type. There is no schema engine behind it, which is why a type costs almost nothing to create and nothing to change.

## Create one

Click `+` on the **TYPES** header in the sidebar (**Create new type**), or run **New Type** from the command palette. Give it a name, such as `Matter`. Métis writes `matter.md` at the vault root:

```yaml
---
type: Type
---
# Matter
```

Creating a type that already exists is refused, and so is deleting a type while notes still use it. The message tells you how many notes stand in the way, and you change their `type` first.

## Shape how it behaves

Right-click the type in the sidebar for **Change display name…**, **Customize icon & color…** and **Delete type**. The customize popover offers **Icon** (with a search box), **Color** and **Template**. Everything it writes is plain frontmatter you can also edit by hand:

```yaml
---
type: Type
_icon: gavel
_color: "#3b82f6"
_order: 0
_sidebar_label: Matters
_list_properties_display:
  - status
  - belongs_to
_sort: "modified:desc"
---
# Matter
```

| Field | What it does |
| --- | --- |
| `_icon` | A Phosphor icon name in kebab-case, such as `gavel` or `briefcase`. The picker in the app searches the same list. |
| `_color` | The accent used for the type and its notes. A hex value or a named color. |
| `_order` | Position in the sidebar. Lower comes first. |
| `_sidebar_label` | An explicit sidebar label, which also turns off automatic pluralization for this type. |
| `_list_properties_display` | Properties shown as chips on notes of this type in the note list. |
| `_sort` | Default note list order, as `modified:desc`, `created:asc`, `title:asc`, `status:asc` or `property:<name>:asc`. |
| `visible` | Set it to `false` to keep the type out of the sidebar. |

## What a new Matter starts with

When Rafael runs **New Matter**, Métis copies fields and body from the Type note into the new file. Here is the firm's Matter type:

```yaml
---
type: Type
_icon: gavel
court:
hearing_date:
status: Intake
belongs_to:
---
# Matter

## Facts

## Strategy

- [ ] Confirm the filing deadline
```

| In the Type note | In each new Matter |
| --- | --- |
| `court:` with no value | An empty `court` field waiting to be filled |
| `status: Intake` | `status: Intake` |
| `belongs_to:` with no value | An empty relationship slot |
| `_icon`, `_color` and other `_` keys | Nothing; they describe the type |
| `title`, `template` | Nothing; reserved |
| The `## Facts` / `## Strategy` / checklist body | The same body |

The body rule needs care. Métis copies the text under the `# Matter` heading only if some line in it looks like a skeleton: a `## ` heading, a `- [ ] ` item, or a `Label:` line. A Type note whose body is just a paragraph explaining when to use the type keeps that paragraph to itself. If you want both an explanation and a template, put the template in a `template:` frontmatter field and write the explanation in the body.

## How many types Sumi Advocacia actually needs

Five: Note, Person, Project, Topic and Procedure. Matters are Projects (`project-aurora-labor-defense`, `project-vale-norte-contract`, `project-lins-estate`). The firm's recurring routines are Procedures (`New client intake`, `Weekly deadline review`, `Monthly billing close`). Clients are People and companies, and the rest is Notes.

What they do not need is a type per practice area. Litigation, Client intake, Deadline control and Billing are answers to "which part of the firm is this", and a property or a saved view handles that question better than a type does. A type earns its place when several notes share a role, show the same properties and get listed together.

Next: [Build custom views](/guides/build-custom-views) for listing notes across types, and [Types](/concepts/types) for how types sit in the vault model.

---

# Manage display preferences

Generated from `site/guides/manage-display-preferences.md` for the docs route `/guides/manage-display-preferences`.

# Manage display preferences

Open Settings with `Cmd+,` (`Ctrl+,` on Windows and Linux). What you set there stays on this computer. Helena can run Métis dark on her laptop and light on the office iMac, against the same vault, and neither setting ends up in Git.

Two things are exceptions, and both are on purpose: zoom is remembered per vault, and a single note's width is written into the note.

## Language and dates

**Display language** picks the interface language. **System ({language})** uses the operating system's language when Métis has it and English when it does not. A string that has not been translated yet shows in English, so a partial translation is still usable.

**Date display** changes how dates read outside the fields where you edit them:

| Option | 11 May 2026 shows as |
| --- | --- |
| **ISO** | 2026-05-11 |
| **Friendly** | May 11, 2026 |
| **European** | 11/5/2026 |
| **US** | 5/11/2026 |

In a firm where everyone reads `11/5` as the 11th of May, the US option is a trap. I use ISO because it is also what the frontmatter contains, so the screen and the file agree.

## Theme

Under **Appearance** there are four choices. **Light** and **Dark** do what they say. **Hybrid** keeps the sidebar dark and the note light. **System** tracks the operating system and switches with it during the day.

From the command palette you can reach **Use Light Mode**, **Use Dark Mode** and **Use System Theme**. Hybrid has no palette command, so pick it in Settings.

## How much fits on screen

Zoom runs from 80% to 150% in steps of 10: `Cmd+=` and `Cmd+-` to change it, `Cmd+0` (**Reset Zoom**) for 100%. The palette label includes the current value, for example **Zoom In (110%)**. The level is stored per vault on this machine, so a vault you only open on a projector can sit at 130% without affecting the others.

Width has two levels. **Default note width** in Settings is **Normal** (a comfortable line length for prose) unless you change it to **Wide**. Any one note can differ: the breadcrumb bar has **Switch to wide note width**, and the choice is saved as `_width: wide` in that note's frontmatter, so it follows the file to other machines. Bianca sets it on the hearing calendar table and leaves her drafting notes at Normal.

The palette has **Use Wide Note Width** for the open note and **Use Wide Note Width by Default** for the setting. Sheet notes and HTML file previews ignore all of this and always use the full width.

## Type names in the sidebar

With **Pluralize type names in sidebar** on (the default), a type called Project gets a section called Projects. The plural is guessed from English rules, so unusual names can come out wrong.

For one type, set `_sidebar_label` on its Type note; that beats the setting. Sumi Advocacia writes `_sidebar_label: Matters` on Project because lawyers say matter, not project. To see every type name exactly as written, switch the setting off.

## Which files appear

**Hide files and folders ignored by Git** (on by default) keeps anything in `.gitignore` out of notes, search, quick open and the folder tree. The **All Notes visibility** switches for PDFs, images and other files are covered in [Use media previews](/guides/use-media-previews).

---

# Organize the Inbox

Generated from `site/guides/organize-inbox.md` for the docs route `/guides/organize-inbox`.

# Organize the Inbox

The Inbox is every Markdown note that has not been marked organized yet. A note leaves it when you say it is done, not when it looks tidy.

## What lands in the Inbox

Métis shows a note in the Inbox when all of these hold:

- It is a visible Markdown note.
- It is not archived.
- It is not a Type document.
- Its frontmatter does not say `_organized: true`.

The pills at the top of the list narrow it by age: **Week**, **Month**, **All**, each with a count. Start with **Week** when the backlog is large. When nothing is left you see **All notes are organized**.

## Mark a note organized

`Cmd+E` on macOS, `Ctrl+E` on Windows and Linux. The same action sits in the breadcrumb bar as **Set note as organized**, and in the command palette as **Mark as Organized**. All three write `_organized: true` into the note's frontmatter, which is what removes it from the Inbox.

Got it wrong? **Mark as Unorganized** sends it back.

For a batch, select several notes in the list and use **Organize selected notes**. The same bulk bar offers **Archive selected notes** and **Permanently delete selected notes**.

With **Auto-advance to next Inbox item** on (Settings, **Workflow**), marking a note organized opens the next visible Inbox note right away. That turns triage into one keystroke per note.

## What Bianca does to each note

Bianca Torres reviews the Sumi Advocacia Inbox every Monday. For each note she decides one thing: does this note need to be found again, and from where?

A note about a hearing date for the Lins inventory becomes:

```yaml
---
type: Note
belongs_to: "[[project-lins-estate]]"
_organized: true
---
```

A note that turned out to be a reminder gets archived. A note that was a duplicate gets deleted. A note whose title said nothing useful (`# Ligar depois`) gets a real title first, because the title is what she will search for in three months.

## Stop at useful

Setting `type` and one relationship covers most notes. Add `status` when the note tracks work that can be finished, such as a note under the Weekly deadline review procedure. Skip the rest.

Before filling in anything else, Bianca names the view or search that will read it. "Matters by court" justifies a `court` field. "Might be handy" does not.

## Turning the Inbox off

**Organize notes explicitly** in Settings, **Workflow**, controls the whole workflow. Turn it off and the Inbox section disappears, the organize toggle goes away, and All Notes becomes the default list. That is a fair choice if you file notes as you write them. Everything described above assumes it is on, which is the default.

Related: [Capture a note](/guides/capture-a-note) for the other half of the loop, and [the Inbox concept page](/concepts/inbox) for the reasoning behind it.

---

# Ask the AI

Generated from `site/guides/use-ai-panel.md` for the docs route `/guides/use-ai-panel`.

# Ask the AI

Every Monday Caio Mendes opens the AI workspace and types one prompt: "Compare the filing dates in [[project-aurora-labor-defense]] and [[project-vale-norte-contract]] and list anything due before Friday." Both notes go along with the question, because a `[[wikilink]]` in a prompt attaches that note's content before sending. The header shows `+ {count} linked` so he can see how much is leaving with the message.

None of this appears unless **Enable Métis AI features** is on in Settings. With it off, the AI workspace, the palette mode and the related commands are hidden.

## Asking without leaving the note

For a quick question mid-draft, press `Cmd+K` and type a space before anything else. That space flips the command palette into AI mode (the footer reads `{agent} mode` and `↵ send`), and the open note goes along as context. Bianca uses it to check a clause against the estate inventory without opening a second panel.

Anything longer, or anything you want to come back to, belongs in the workspace, which keeps a list of chats in its sidebar.

## The controls at the top

| Control | What it decides |
| --- | --- |
| **AI target** | Who answers. Grouped into **Local agents**, **Local models** and **API models**; agents carry an **Installed** or **Unavailable** tag. Empty, it says **No installed AI targets**. |
| **Model** | Only for agents that publish a model list. **Agent default** leaves the choice to the CLI. Remembered per agent on this computer. |
| **Vault Safe** / **Power User** | Vault Safe allows file, search and edit tools only. Power User adds shell commands in this vault. Stored per vault. |

Flipping the permission mode while an answer is streaming changes the next message, not the current one.

Chat management lives in the sidebar: **New chat**, **Archive chat**, and **Open in separate window** for a second monitor (**Dock AI workspace** puts it back).

## Reading the answer

Each reply has **Copy response** and **Regenerate response**. **Fork chat from here** starts a branch at that point, which is how I try a second follow-up without losing the first thread. Tool calls show as **Tool use** blocks with their input and output, and agents that stream their reasoning get a collapsible **Reasoning** block.

**Stop response** cuts a stream short. What arrived so far stays, marked "Stopped.", and the target you picked is still selected for the next prompt.

## When the target does not answer

While Métis checks for the agent, the panel says "Checking AI agent availability". If the check fails you see "{agent} is not available on this machine", and the prompt box says "{agent} is not installed. Open AI Agents in Settings." Install that CLI or pick another target. If it is installed and still not found, go to [Agent not detected](/troubleshooting/ai-agent-not-found).

Local and API models skip this check since there is no program to look for. They only need an endpoint that responds, set up in [Set up AI models](/guides/configure-ai-models).

## Check the files afterwards

Vault Safe limits the tools, and an edit tool can still rewrite a whole note. Before committing what an agent did, open **Changes** or switch the editor to **Git diff** and read it. Having the vault in Git is what makes that cheap; see [Commit and push](/guides/commit-and-push).

---

# Use the command palette

Generated from `site/guides/use-command-palette.md` for the docs route `/guides/use-command-palette`.

# Use the command palette

`Cmd+K` on macOS, `Ctrl+K` on Windows and Linux. One input, every command Métis can run right now, no menu hunting.

Arrow keys move, `Enter` runs, `Esc` closes. The footer repeats it: **↑↓ navigate**, **↵ select**, **esc close**.

## How the matching works

The placeholder says **Type a command...**, and typing filters as you go. Métis matches your characters in order, so they do not have to be next to each other: `tog ai` finds **Toggle AI Panel** and `cmp` finds **Commit & Push**.

Each command is matched against its label first, then its hidden keywords, then its group name. That is why `outline` finds **Toggle Table of Contents** and `inspector` finds **Toggle Properties Panel**, even though neither word appears in those labels. When nothing matches you get **No matching commands**.

With an empty query, commands are grouped in a fixed order: Navigation, Note, Git, View, Settings. Once you type, results are ranked by score instead.

## Only what is available

The palette hides commands that cannot run. **Toggle Diff Mode** appears only when the open note has uncommitted Git changes. **Zoom In (150%)** drops out at the maximum. Git commands need a Git vault. So an empty-looking palette is telling you something about the current state.

Commands that exist in your vault but not in anyone else's are the type commands. Sumi Advocacia gets **New Project**, **New Person**, **New Procedure** for creating notes, and **List Projects**, **List People** for jumping to a type's notes. Add a type and its commands appear.

## The ones worth memorizing

Most of what you reach for daily has a shortcut, and the palette shows it next to the command:

| Command | Shortcut |
| --- | --- |
| **New Note** | `Cmd+N` |
| **Save Note** | `Cmd+S` |
| **Mark as Organized** | `Cmd+E` |
| **Add to Favorites** | `Cmd+D` |
| **Toggle Properties Panel** | `Cmd+Shift+I` |
| **Toggle Table of Contents** | `Cmd+Shift+T` |
| **Toggle AI Panel** | `Cmd+Shift+L` |
| **Toggle Raw Editor** | `Cmd+\` |
| **Open in New Window** | `Cmd+Shift+O` |
| **Open Settings** | `Cmd+,` |

Plenty of commands have no shortcut and live only here: **New Type**, **Change Note Type…**, **Move Note to Folder…**, **Export note as PDF**, **Set Note Icon**, **Commit & Push**, **Pull from Remote**, **Resolve Conflicts**, **Reload Vault**, **Repair Vault**, **Restore Deleted Note**.

## Asking the agent instead

Start your input with a space and the palette switches to AI mode. The footer changes to the agent's name plus **↵ send**, and what you type goes to the configured AI target. Useful for "summarize the open Vale Norte note" when you do not want to open the panel.

## Quick Open is a different palette

`Cmd+P` (or `Cmd+O`) opens Quick Open, which searches notes by title. The palette's **Search Notes** command opens the same thing. Type a title, pick a result. When nothing matches, it offers **Create note "Lívia Prado"** so a missing note is one keystroke away.

The full list of bindings is in [Keyboard Shortcuts](/reference/keyboard-shortcuts).

---

# Use HTML Blocks

Generated from `site/guides/use-html-blocks.md` for the docs route `/guides/use-html-blocks`.

# Use HTML Blocks

A fenced `html` block in a note renders as a live preview, locked inside a sandbox. On disk it is still just a code fence, so the file stays readable anywhere. I reach for one when a note needs a layout Markdown cannot draw, like a status card at the top of a matter.

## A card for the Aurora matter

This sits at the top of `project-aurora-labor-defense`. It reads the note's own frontmatter, one cell of the caseload plan and the lead's name from another note:

````md
```html height="240"
<style>
  .card { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; font: 14px system-ui; }
  .k { opacity: .6; font-size: 11px; text-transform: uppercase; }
  .v { font-size: 20px; font-weight: 600; }
</style>

<div class="card">
  <div><p class="k">Status</p><p class="v">{{upper(status)}}</p></div>
  <div><p class="k">Next hearing</p><p class="v">{{formatDate(hearing_date, "long")}}</p></div>
  <div><p class="k">Lead</p><p class="v">{{[[person-helena-sumi]].title}}</p></div>
  <div><p class="k">Fees 26q1</p><p class="v">{{formatCurrency([[sumi-caseload-plan]].C2, "BRL", 0)}}</p></div>
</div>
```
````

Pick **HTML block** in the slash menu to insert an empty one. Changing the markup is a raw-mode job (`Cmd+\`); the preview cannot be typed into.

Everything between `{{` and `}}` is filled in before the HTML is cleaned. A bare name like `status` is a property of this note (`this.status` means the same). After a wikilink, `.title` or any property name reads another note, `.C2` reads a sheet cell and `.3` reads a body line. [Vault Expressions](/reference/vault-expressions) has the helper list.

When an expression cannot be resolved, the braces stay on screen as typed. A misspelled property shows up as `{{hearng_date}}`, which is easier to catch than an empty box.

## Height

The fence takes `height="..."` in pixels, between 180 and 960. Missing, out of range or not a number gives 320. Quotes are optional, single or double.

To resize without opening raw mode, drag the bottom edge of the preview, or focus the **Resize height** handle: `ArrowUp`/`ArrowDown` change it by 24 px, `PageUp`/`PageDown` by 96 px, `Home` goes back to 320. The block toolbar has **Copy source**, **Open raw editor** and **Reset height**.

## What the sandbox removes

The preview is an iframe with no network. Before it renders, Métis cleans the markup:

| You wrote | What happens |
| --- | --- |
| `<script>` | Removed, unless the fence opts in (next section) |
| `<link>`, `<iframe>`, `<embed>`, `<object>`, `<base>`, `<meta>` | Removed |
| `src`, `srcset`, `poster`, `action`, `formaction`, `ping`, `xlink:href` | Attribute removed from every element |
| `@import` or `url(...)` in CSS | Removed |
| `<style>` and `style="..."` | Kept |
| `<a href="...">` | Kept, opens in a new window (`http`, `https`, `mailto`, `tel`, `metis`) |

The content policy behind it also refuses connections, workers, frames, form posts and `base` URLs. Images and media load only from `data:` or `blob:` URLs, fonts only from `data:`. So a logo has to be inlined as a `data:` URI.

If cleaning leaves nothing to show, the block says **This HTML was blocked by the sandbox rules.** with an **Open raw editor** button next to it.

## Scripts

Add `scripts="sandboxed"` to the fence and inline scripts run, on a separate origin from the app. This one counts the days left until the hearing, which a template expression cannot do:

````md
```html height="180" scripts="sandboxed"
<p id="countdown"></p>

<script type="application/json" id="hearing">
{{json(hearing_date)}}
</script>

<script>
  const date = JSON.parse(document.getElementById("hearing").textContent || "null");
  const out = document.getElementById("countdown");
  if (!date) {
    out.textContent = "No hearing scheduled";
  } else {
    const days = Math.ceil((new Date(date) - new Date()) / 86400000);
    out.textContent = days >= 0 ? `${days} days to the hearing` : "Hearing date has passed";
  }
</script>
```
````

The rules for scripts:

- Only inline code runs. `<script src="...">` is dropped.
- A script with no `type`, `text/javascript` or `application/javascript` executes.
- `application/json`, `application/ld+json` and `text/plain` are kept as inert data, and their `id` survives so your code can find them. That is the pattern above: `json(...)` writes escaped data, the script reads it.
- The script sees its own DOM. It cannot reach the Métis window, Tauri commands, storage, the network, workers, forms or frames.

When a script seems dead, check those first: the fence lacks `scripts="sandboxed"`, or the code came from a `src`. When CSS seems dead, it usually relied on `url(...)` or `@import`.

---

# Use media previews

Generated from `site/guides/use-media-previews.md` for the docs route `/guides/use-media-previews`.

# Use media previews

A vault holds more than Markdown. Sumi Advocacia keeps signed contracts as PDFs, photos of filed documents, and the occasional HTML export from a court system. Métis previews those files in place so you do not leave the app to check what is inside one.

## What previews and what does not

Select a file in a folder or in a note list and Métis picks a preview from the extension:

| Preview | Extensions |
| --- | --- |
| Image | `apng`, `avif`, `bmp`, `gif`, `ico`, `jpeg`, `jpg`, `png`, `svg`, `tif`, `tiff`, `webp` |
| PDF | `pdf` |
| Audio | `aac`, `flac`, `m4a`, `mp3`, `oga`, `ogg`, `opus`, `wav`, `wave` |
| Video | `m4v`, `mov`, `mp4`, `ogv`, `webm` |

Text-like files (`yml`, `json`, `csv`, `txt`, source code, and a long list of similar extensions) open in the raw editor instead, as text.

Anything else gets **Preview unavailable** and a single button, **Open in default app**, which hands the file to the operating system. The preview header also has **Reveal**, **Copy path**, **Copy link** and **Open**, so a `.docx` from opposing counsel is two clicks from Word without hunting for it in Finder.

## HTML files open sandboxed

A standalone `.html` file renders inside a sandboxed frame. Before rendering, Métis strips `script`, `iframe`, `form`, `input`, `object`, `embed`, `meta` and `base` elements, and applies a content policy that blocks scripts, network requests and form submissions.

References are rewritten: an image or stylesheet that lives inside the vault is pointed at the local file, and anything remote is dropped. So a court export that pulls a tracking pixel from a remote host renders without contacting it.

That means some pages will look wrong, which is the trade. Two ways out:

- `Cmd+\` (**Toggle Raw Editor**) shows the source so you can read or edit the markup.
- **Open in default app** sends the file to your browser, where it runs with everything enabled. Do that when you trust the file and need its scripts.

## Images you paste into notes

Paste or drop an image into a note and Métis copies the file into `attachments/` at the vault root, naming it `<timestamp>-<original-name>`, then writes a relative Markdown reference to that copy. The note stays portable: clone the repo somewhere else and the image is still there.

Drag and drop accepts `jpg`, `jpeg`, `png`, `gif`, `webp`, `svg`, `bmp` and `tiff`. HEIC and HEIF are refused with a message telling you to export as JPG or PNG first, which is what you will hit when dropping a photo straight off an iPhone.

## Pasting from a web page

Copy a block from a web page and paste it into a note. The text lands immediately, and Métis downloads the images it finds in the background. Successful downloads become `attachments/...` references. The ones that fail keep their original URLs, and you get **Métis kept the original links because {failedCount} of {totalCount} pasted images could not be saved locally.**

The download has limits worth knowing, because they explain most failures:

- 15 MiB per image, checked before and during the download.
- 15 second request timeout, at most 5 redirects.
- The response has to be a JPEG, PNG, GIF, WebP, BMP or TIFF. An SVG served from the web is refused here.
- Only `http` and `https`, no URLs with embedded credentials, and the host has to resolve to a public address. Links to `localhost`, `*.local` or any private range are refused, which stops a pasted page from making Métis fetch something on your network.

## Which files show up in All Notes

Out of the box, All Notes lists Markdown and nothing else. Settings has three switches under **All Notes visibility** (**Show PDFs**, **Show Images**, **Show Unsupported Files**), all off. Caio turns on PDFs so the signed engagement letters show up next to the matter notes; the photos stay hidden.

The switches only touch All Notes. Open the `attachments/` folder in the sidebar and every file is there regardless.

Separately, **Hide files and folders ignored by Git** keeps anything matched by the vault's `.gitignore` out of notes, search, quick open and folders. It is on by default.

Related: [Files and media](/concepts/files-and-media) for the model behind this, and [Manage display preferences](/guides/manage-display-preferences) for the rest of the Settings surface.

---

# Use The Rich Editor

Generated from `site/guides/use-rich-editor.md` for the docs route `/guides/use-rich-editor`.

# Use The Rich Editor

The block editor saves ordinary Markdown. For each feature, the question that matters is what it writes to the file, if anything.

Shortcuts are shown for macOS. On Windows and Linux, read `Cmd` as `Ctrl`. Everything else is in [Keyboard Shortcuts](/reference/keyboard-shortcuts).

## Writing a matter note

Say Bianca opens `project-lins-estate` to log what came out of the heir meeting. She types `/` on an empty line and gets the slash menu. The standard blocks are there (headings, lists, tables, quotes, code), plus the ones Métis adds:

| Type | Gets you |
| --- | --- |
| `/callout` | A submenu with the 13 callout types |
| `/date`, `/today` | Today's date as text, e.g. `2026-11-14` |
| `/time` | The current time, e.g. `14:05` |
| `/math`, `/equation` | A LaTeX block |
| `/mermaid`, `/flowchart` | A Mermaid diagram |
| `/whiteboard` | A drawing canvas |
| `/html`, `/iframe` | A sandboxed [HTML block](/guides/use-html-blocks) |

There is also a combined date-and-time item. All three date and time items use the computer's clock and insert plain text, so the value never changes after you type it.

Her list of documents to request from the heirs starts as bullets. `Cmd+T` turns the current block into a checkbox and back, which is faster than retyping the list.

## What the file keeps

Some editor features have a Markdown form and some exist only on screen. Knowing which is which saves surprises when someone opens the note in another tool.

| In the editor | In the `.md` file |
| --- | --- |
| Highlight (`Cmd+Shift+M` or the toolbar) | `==text==` |
| Callout | `> [!type] Title` followed by `>` lines |
| Code block with a language picked | A fenced block tagged with that language |
| Line numbers on code | Nothing |
| A collapsed heading or list item | Nothing |
| Right-to-left layout of a quote | Nothing |

A code block can come from the slash menu, from `Cmd+Shift+Backtick` on the current block, or from typing three backticks and `Enter`. Pick the language on the block to get highlighting.

Collapsing works on headings (everything down to the next heading of equal or higher rank) and on bullet, numbered and checklist items (their nested children). Use the arrow beside the block, or select it and press `Cmd+Enter`. Two people can have the same note folded differently; the file is identical.

## Callouts

The editor turns a blockquote that starts with a `[!type]` marker into an editable callout and saves it back in the same form. Caio's reminder at the top of the deadline procedure looks like this on disk:

```md
> [!warning] Court recess
> No filings count between 20 December and 20 January. Recheck every deadline that crosses it.
```

The marker ignores case, so a GitHub alert such as `> [!IMPORTANT]` works too. The 13 types are `note`, `abstract`, `info`, `todo`, `tip`, `success`, `question`, `warning`, `failure`, `danger`, `bug`, `example` and `quote`. These aliases map onto them:

- `abstract`: `summary`, `tldr`
- `tip`: `hint`, `important`
- `success`: `check`, `done`
- `question`: `help`, `faq`
- `warning`: `caution`, `attention`
- `failure`: `fail`, `missing`
- `danger`: `error`
- `quote`: `cite`

Any other word renders as `note`. Callouts are always shown open. A marker with a fold sign after it, like `[!warning]-`, is left as a plain blockquote, since Métis has no folded state to give it. To change a callout's type or title, edit the marker in raw mode.

### Arabic next to Portuguese

Quotes and callouts set their direction from the first letter that has one. Arabic or Hebrew means right to left; anything else stays left to right. For callouts, the `[!type]` marker is skipped and the title decides.

That lets Bianca keep both versions of a confidentiality clause for a client contract in one note:

```md
> [!quote] البند 7: السرية
> يلتزم الطرفان بالحفاظ على سرية جميع المعلومات.

> [!quote] Cláusula 7: Confidencialidade
> As partes mantêm sigilo sobre todas as informações trocadas.
```

## Working on whole blocks

`Esc` leaves text editing and selects the block the cursor was in. Rearranging the agenda for the partners meeting is then a keyboard job:

| Key | Effect |
| --- | --- |
| `Up` / `Down` | Select the previous or next block |
| `Shift+Up` / `Shift+Down` | Grow the selection |
| `Cmd+Shift+Up` / `Cmd+Shift+Down` | Move the selected blocks |
| `Cmd+B`, `Cmd+I`, `Cmd+U`, `Cmd+E`, `Cmd+Shift+X` | Bold, italic, underline, code, strikethrough on all of them |
| `Cmd+C`, `Cmd+X`, `Cmd+V`, `Delete` | Act on the selection |
| `Enter` | Back to text editing |
| Any letter | Replaces the selection with that letter |

A collapsed heading counts as its whole section here. Move it and everything folded under it moves too, and the same goes for copy, cut and delete.

## Raw mode

`Cmd+\` swaps the block editor for the Markdown source of the same note. I use it for anything the blocks hide: frontmatter (including system keys like `_display` and `_sheet`), callout markers, and the odd paste from a court website that came in as a mess.

Raw mode also checks the frontmatter as you type. It warns about two errors that would otherwise break the note's properties without saying so: a frontmatter block with no closing `---` line, and tab characters used for indentation, which YAML does not accept.

Related: [Use Wikilinks](/guides/use-wikilinks) for linking while you write, [Use The Table Of Contents](/guides/use-table-of-contents) for long notes, and [Use Media Previews](/guides/use-media-previews) for pasted images and other files.

---

# Use Spreadsheets

Generated from `site/guides/use-spreadsheets.md` for the docs route `/guides/use-spreadsheets`.

# Use Spreadsheets

Lívia runs the firm's numbers from a note called `sumi-caseload-plan`: one row per matter, hours and fees per quarter, a column that says whether each matter is on budget. It opens as a grid in Métis, and on disk it is a Markdown file with a CSV body.

The grid editor is desktop only. The mobile app shows **Spreadsheets not supported on mobile yet** where the grid would be.

## What the file looks like

```md
---
type: Project
_display: sheet
status: Active
belongs_to:
  - "[[project-metis-intake]]"
_sheet:
  frozen_rows: 1
  columns:
    A:
      width: 220
  cells:
    E2:
      num_fmt: "0.00%"
---
Matter,Hours 26q1,Fees 26q1,Target,On target
[[project-aurora-labor-defense]],142,86000,90000,=C2/D2
[[project-vale-norte-contract]],98,61000,70000,=C3/D3
[[project-lins-estate]],51,24000,30000,=C4/D4
Total,=SUM(B2:B4),=SUM(C2:C4),=SUM(D2:D4),=C5/D5
```

`_display: sheet` is the only thing that makes it a grid. The rest of the frontmatter is the same as any note, so the plan still has a type, a status and a `belongs_to` link. Column widths, frozen rows and cell formats sit under `_sheet` as plain YAML. [Spreadsheet File Format](/reference/spreadsheet-format) documents every key.

If a script or an agent edits this file, it has to read the body as CSV (a quoted cell can contain commas) and write formulas back as formulas. Saving `0.96` over `=C2/D2` loses the calculation for good.

To start one, run **New Sheet** from the command palette, or take an existing note and set **Display as** to **Sheet** in the Properties panel. Both just add `_display: sheet`.

## Moving around

| Key | In the grid |
| --- | --- |
| Arrows | Move the active cell |
| `Shift` + arrows | Extend the selection |
| `Tab`, `Home`, `End`, `PageUp`, `PageDown` | The usual spreadsheet jumps |
| `Enter` | Edit the selected cell |
| `Escape` | Stop editing, stay in the grid |
| `Delete`, `Backspace` | Clear the selection |

A value that starts with `=` is a formula, such as `=SUM(C2:C4)` or `=IF(E2>=1, "On budget", "Over")`. After two letters of a function name, a list of up to eight functions appears, and picking one types the name and its `(` for you. [Spreadsheet Formulas](/reference/spreadsheet-functions) lists what is supported.

## Matters as links

The first column of the plan is wikilinks. Type `[[` in a cell and the note picker appears, the same one the editor uses. Outside edit mode the cell shows the note's title and icon; inside it you see the raw `[[...]]` text. `Cmd`-click (`Ctrl`-click on Windows and Linux) opens the note.

## Formulas that read other notes

This is the part I use most. A sheet can pull numbers from the rest of the vault without copying them, and there are three shapes of reference.

**A property in a note's frontmatter.** Say `person-caio-mendes` has `workload: { hours_per_week: 40 }`. Then `=[[person-caio-mendes]].workload.hours_per_week` returns `40`, and `=[[project-lins-estate]].status` returns the status text. Only single values come through (numbers, true/false, text). Lists, nested maps, missing notes, missing keys and links that match more than one note all give `#N/A`.

**A cell in another sheet.** `=[[sumi-fee-schedule]].C4` reads one cell, and `$` pins it the usual way: `$C$4` never shifts when copied, `C$4` keeps the row, `$C4` keeps the column. Ranges do not cross notes, so do the `SUM` in the sheet that owns the data and read the total.

**A line of a note's body.** `=[[partners-meeting-2026-03-02]].2` returns the second line under the frontmatter, commas included. Lines count from 1.

The second and third shapes look alike, so the rule is: a letter and a number after the dot (`C4`) is a cell, a bare number (`4`) is a line, anything else is a property path. That also means a property named like `B2` cannot be read this way.

References can chain four deep, so the plan can read a fee schedule that reads a rate card. A loop comes back as `#N/A`.

## The right-click menu

Select first, then right-click. Every item applies to the whole selection.

Formatting:

| Item | Does |
| --- | --- |
| **Number** | Sets `#,##0.00` |
| **Percentage** | Sets `0.00%` |
| **Currency (USD)**, **Currency (EUR)** | Sets `"$"#,##0.00` or `"€"#,##0.00` |
| **Increase decimals**, **Decrease decimals** | One place more or less |
| **Auto** | Removes the number format |
| **Bold**, **Italic** | Toggles the style |
| **Wrap text** / **Unwrap text** | Toggles wrapping; the label shows which |
| **Clear formatting** | Deletes the cell's entry under `_sheet` |

Structure (labels name the row or column you clicked, e.g. **Delete row 4**):

| Item | Does |
| --- | --- |
| **Insert 1 row above** / **below** | Adds a row |
| **Insert 1 column left** / **right** | Adds a column |
| **Delete row** / **Delete column** | Removes it |
| **Freeze up to row** / **column** | Pins everything above or to the left |
| **Unfreeze rows** / **Unfreeze columns** | Shown only while something is frozen |

There is no alignment item. For that, add `horizontal_align` or `vertical_align` to the cell under `_sheet` in raw mode.

---

# Navigate a note by heading

Generated from `site/guides/use-table-of-contents.md` for the docs route `/guides/use-table-of-contents`.

# Navigate a note by heading

The **Table of Contents** panel turns the headings of the open note into a clickable outline. It is the fastest way around a note that has outgrown one screen.

## Open and close it

`Cmd+Shift+T` on macOS, `Ctrl+Shift+T` on Windows and Linux. The same toggle sits in the breadcrumb bar as **Open table of contents** and in the command palette as **Toggle Table of Contents** (search for `toc` or `outline` and it comes up).

The panel needs an open note. Without one it says **No note selected**.

## What it shows

The note title sits at the root of the outline, and H1, H2 and H3 headings hang under it, nested by level. H4 and below are left out, so splitting a note into six heading levels buys you nothing here.

Click an entry and Métis scrolls that heading to the middle of the editor. Entries with children can be collapsed, which helps on a long procedure where you only care about one phase. A heading with no text is listed as **Untitled heading**. A note with no headings shows **No headings in this note**.

When the first H1 repeats the note title, Métis folds it into the root entry, so the title is listed once.

## Write headings worth navigating

The panel is only as useful as the structure underneath it. The Sumi Advocacia procedure note for the Weekly deadline review reads:

```md
# Weekly deadline review

## Inputs
## Court calendar check
## Reassignments
### Helena
### Bianca
## Output: Monday summary
```

Six entries, each one a thing Caio does on Monday, and the Helena and Bianca entries let him jump straight to whoever he is reassigning work from.

The Vale Norte matter note is the opposite case. It grew to four screens of facts, correspondence and filings under a single title, so its outline was one line. Rafael split it at the three places the subject changed, and now the panel is how he finds the filing history during a call.

Related: [Use the rich editor](/guides/use-rich-editor) for the heading commands and [the editor concept page](/concepts/editor).

---

# Use wikilinks

Generated from `site/guides/use-wikilinks.md` for the docs route `/guides/use-wikilinks`.

# Use wikilinks

A wikilink points at another note by its path stem, which is the vault-relative path without the `.md`. `[[person-helena-sumi]]` resolves to `person-helena-sumi.md`, wherever it sits in the vault.

```md
Helena ([[person-helena-sumi]]) argued the preliminary objection in
[[project-aurora-labor-defense]]. Deadline control stays with
[[person-caio-mendes|Caio]].
```

The pipe sets the display text. Without it, Métis shows the last path segment with dashes turned into spaces.

## Let autocomplete pick the target

Type `[[` in the editor and the suggestion list opens right away, before you type anything. `@` opens the same list after two characters. Both insert a wikilink.

The list matches your query against the note title, its aliases, its type and its path, and shows up to ten results. When two notes share a title, Métis appends the parent folder so you can tell `Deadlines (project-aurora-labor-defense)` from `Deadlines (project-lins-estate)`.

Type a name that does not exist yet and the last item becomes **Create a new note called "Padaria Aurora"**. Picking it creates the note and links to it in one step, which is the fastest way to grow a vault while you write.

## Links in frontmatter are relationships

Métis reads any frontmatter field whose value contains a wikilink as a relationship, so the field name is yours to choose:

```yaml
---
type: Note
belongs_to: "[[project-vale-norte-contract]]"
related_to:
  - "[[topic-plain-language-contracts]]"
  - "[[person-rafael-okada]]"
reviewed_by: "[[person-helena-sumi]]"
---
```

Three names carry extra meaning. `belongs_to` is the parent link, `has` (and any `has_*` field) is the child link, and `related_to` is the general connection. Anything else, such as `reviewed_by` above, is kept and shown under its own label. Incoming `belongs_to` links appear on the other note as **Children**, and incoming `related_to` links as **Referenced by**.

Quote the value. `belongs_to: [[project-lins-estate]]` is ambiguous YAML, so write `belongs_to: "[[project-lins-estate]]"`. Use a YAML list when a field holds more than one target, as in `related_to` above.

## Body or frontmatter

Put the link in the body when the connection is part of the sentence. Put it in frontmatter when you want to filter on it later: a custom view can ask for notes whose `belongs_to` contains `project-aurora-labor-defense`, and it cannot ask that of a sentence.

Doing both is normal. Rafael's note on the Vale Norte dispute carries `belongs_to` in frontmatter and still mentions `[[person-livia-prado]]` in the paragraph about billing.

## Renames keep the links

Rename a note inside Métis and it rewrites every wikilink that pointed at the old stem. Rename the file outside the app and Métis notices on the next window focus, using Git to spot the rename, and offers to update the links for you.

That is the main reason to pick a filename you can live with. Métis repairs links, and it cannot repair a title that told you nothing.

See [Relationships](/concepts/relationships) for how these links feed the properties panel and backlinks, and [View Filters](/reference/view-filters) for filtering on relationship fields.

---

# Vault templates

Generated from `site/templates/vault-templates.md` for the docs route `/templates/vault-templates`.

# Vault templates

A template is a folder of Markdown files that gives a new vault its first types, a few example notes and at least one saved view. Métis ships one, and the rest you build from notes you already keep.

This page is also the starting point agents are pointed at when someone asks how to structure a vault.

## What Métis ships

One bundled template: the **Getting Started** vault. It is built entirely from content embedded in the app, so creating it needs no network access, and what you get is a local Git repository with no remote attached.

Three ways in:

- The welcome screen, **Get started with a template**, which creates it at `~/Documents/Métis`.
- The vault menu in the status bar, **Clone Getting Started Vault**, which asks for a parent folder and creates `Getting Started` inside it.
- The command palette, **Restore Getting Started Vault**, available when you hid the default one.

**Create empty vault** is the other starting point. It runs `git init` and seeds only `type.md`, `note.md` and `AGENTS.md`, which is enough for Métis to work and leaves every modeling decision to you.

### What is inside the Getting Started vault

Five type documents, all at the root:

| File | Type | Frontmatter it demonstrates |
| --- | --- | --- |
| `project.md` | Project | `_icon: rocket`, `_color: "#3b82f6"`, `_order: 0` |
| `note.md` | Note | `_icon: note`, `color: green`, `_order: 1`, `_sort: "property:onboarding:asc"` |
| `topic.md` | Topic | `_icon: tag`, `_color: "#f59e0b"`, `_order: 2` |
| `person.md` | Person | `_icon: user`, `_color: "#14b8a6"`, `_order: 3`, `_list_properties_display: [url, related_to]` |
| `type.md` | Type | `_order: 4`, `_sort: "modified:desc"` |

Around twenty notes, mostly a guided tour of the app, each one `type: Note` with `related_to: "[[metis]]"` so the whole set hangs off a single Topic note. Among them:

- `metis.md`, a Topic that explains what the app is.
- `ana-silva.md`, a Person kept there only so you have something to link to.
- `get-familiar-with-metis.md` and `project-dashboard.md`, Projects with `status` and a few properties.
- `launch-plan-spreadsheet.md`, a note with `_display: sheet` that opens as a spreadsheet.
- `sample-report.html`, a standalone HTML file for the sandboxed preview.
- `AGENTS.md` with the vault conventions, plus a `CLAUDE.md` shim that points at it.

One saved view, `views/active-projects.yml`, named "Start here!". It matches `type` equals `Project` or `related_to` containing `metis`, and sorts by the `onboarding` property, which is how the tour notes come out in reading order.

Delete any of it. The vault is yours the moment it exists.

## The conventions a template should follow

Whatever structure you choose, keep these, because Métis and the agents reading your vault depend on them:

- One note per file, kebab-case filename, `.md`.
- The first H1 in the body is the title.
- The kind of note goes in the `type` frontmatter field, never inferred from the folder.
- Notes live flat at the vault root unless you have a reason for folders. Type documents are ordinary notes with `type: Type`, also at the root. Saved views go in `views/*.yml`.
- Relationships are frontmatter fields whose values hold wikilinks, quoted: `belongs_to: "[[project-lins-estate]]"`. A YAML list holds several.
- Frontmatter keys starting with `_` are Métis state (`_organized`, `_archived`, `_icon`, `_order`, `_width`). Set them deliberately and leave the rest alone.
- Notes that should not sit in the Inbox carry `_organized: true`. Example notes in a template usually should.

## Designing one: Sumi Advocacia

Sumi Advocacia is a nine-person firm in Pinheiros doing labor, contracts and estate work. Its template is five types and four views.

Types: Note, Person, Project, Topic, Procedure. Matters are Projects. The firm's recurring routines are Procedures.

```yaml
---
type: Type
_icon: gavel
_color: "#3b82f6"
_order: 0
_sidebar_label: Matters
_list_properties_display:
  - status
  - belongs_to
court:
hearing_date:
status: Intake
---
# Project

## Facts

## Strategy

- [ ] Confirm the filing deadline
```

Empty `court` and `hearing_date` become placeholders on every new matter, `status` arrives as `Intake`, and the body becomes the starting template.

A matter note then reads:

```yaml
---
type: Project
status: Litigation
court: TRT-2
hearing_date: 2026-04-14
belongs_to: "[[person-helena-sumi]]"
related_to:
  - "[[procedure-weekly-deadline-review]]"
_organized: true
---
# Padaria Aurora labor claim defense
```

Views, one per question the firm asks every week:

- `views/active-matters.yml`: `type` equals `Project` and `status` is not `Closed`.
- `views/hearings-next-30-days.yml`: `hearing_date` after `today` and before `in 30 days`.
- `views/unreviewed-clauses.yml`: `type` equals `Note` and `reviewed_on` before `one month ago`.
- `views/people.yml`: `type` equals `Person`, sorted by title.

Two example notes per type is plenty. A template with forty example notes is a vault somebody has to clean out before they can use it.

## Before you hand a template to anyone

Strip it. Real client names, real deadlines, anything under privilege. Remove the Git remote, remove credentials and tokens, and check `attachments/` for files you pasted in while testing. Then open it once in Métis and see whether the sidebar makes sense to someone who has never read your notes.

Related reading: [Types](/concepts/types), [Relationships](/concepts/relationships), [Properties](/concepts/properties), [the Inbox](/concepts/inbox), [Build custom views](/guides/build-custom-views) and [file layout](/reference/file-layout). The bundled vault itself is described in [Getting Started vault](/start/getting-started-vault).

---

# Contributing

Generated from `site/reference/contribute.md` for the docs route `/reference/contribute`.

# Contributing

Everything happens on GitHub, at [hdoria/metis](https://github.com/hdoria/metis). Read [CONTRIBUTING.md](https://github.com/hdoria/metis/blob/main/CONTRIBUTING.md) before your first pull request.

## Bugs

Open an [issue](https://github.com/hdoria/metis/issues) and paste the diagnostics bundle (below) first, since it already carries the build, platform and recent errors. Then write the shortest sequence of clicks that breaks it on your machine. "Saving is broken" gives me nothing to run. A report shaped like "open this note, type this, press that, see this" gets fixed.

## Feature requests

Also [issues](https://github.com/hdoria/metis/issues). Search first and add to an existing thread when one fits, since two half-arguments in one place beat two separate threads.

## Code

Fork, branch, open a [pull request](https://github.com/hdoria/metis/pulls). Keep it to one logical change: a PR that fixes the Git status bar and renames twelve files at the same time is very hard to review.

Before you push, run `pnpm lint`, `pnpm build` and the tests that cover what you touched. Native changes need the Rust checks, mobile changes need the mobile checks. Say in the PR which ones you ran and what came back.

## The diagnostics bundle

Open **Contribute** from the command palette, then **Copy Diagnostics**. It copies plain text to the clipboard:

- the build number and release channel
- the runtime, the platform string and the user agent
- up to eight recent `console.error` and `console.warn` lines

File paths and token-like strings are redacted, and the lines are truncated before they ever reach the clipboard. Nothing is uploaded: the bundle goes to your clipboard and stays there until you paste it. Read it before pasting anyway, because vault and note names can show up in an error message.

When the clipboard is unavailable the dialog says so and keeps the GitHub links working.

---

# Editing these docs

Generated from `site/reference/docs-maintenance.md` for the docs route `/reference/docs-maintenance`.

# Editing these docs

The docs live in `site/`, inside the app repo, so a behavior change and its documentation travel in the same commit. One folder per section: `start/`, `concepts/`, `guides/`, `templates/`, `reference/`, `troubleshooting/`. The sidebar is `site/.vitepress/config.ts`, and a new page only shows up once you add it there.

## Commands

```sh
pnpm docs:dev    # local preview on 127.0.0.1
pnpm docs:build  # pnpm agent-docs, then vitepress build site
```

`pnpm agent-docs` runs `scripts/build-agent-docs.mjs`, which turns `site/` into the bundled copy at `src-tauri/resources/agent-docs/`. That copy is what the in-app AI agent reads, so a docs page you never build is a page the agent cannot see. `docs:build` runs it for you.

## What to update when

| You changed | Update |
| --- | --- |
| A frontmatter key or a vault file the app writes | [Frontmatter keys](frontmatter-fields.md), [Files on disk](file-layout.md) |
| A keybinding or a command | [Keyboard shortcuts](keyboard-shortcuts.md) |
| The view filter parser or evaluator | [View filters](view-filters.md) |
| The release pipeline or the updater | [Releases and updates](release-channels.md) |
| A build target or its prerequisites | [Platforms](supported-platforms.md) |
| A new failure mode a user can hit | a page under `troubleshooting/` |

## Writing rules

Reference pages state facts that someone can check against the code. If you cannot point at the line that implements a sentence, delete the sentence.

Use the exact UI label in **bold** when you name something a user clicks, copied from `src/lib/locales/en.json`. Keep links relative, such as `release-channels.md`, so VitePress and the bundled agent copy both resolve them.

One `# H1` per page. Write the actual command, path or key combination.

---

# Files on disk

Generated from `site/reference/file-layout.md` for the docs route `/reference/file-layout`.

# Files on disk

A vault is a folder. Notes are Markdown files in it, at any depth, and the scanner walks the whole tree. Nothing in the app depends on where a note sits, so you can organize by folder, by type or not at all.

Sumi Advocacia's vault, mostly flat on purpose:

```txt
~/Documents/sumi/
  project-aurora-labor-defense.md
  project-vale-norte-contract.md
  project-lins-estate.md
  person-helena-sumi.md
  person-caio-mendes.md
  weekly-deadline-review.md
  sumi-caseload-plan.md
  project.md
  person.md
  matters/
    aurora-hearing-notes.md
  attachments/
    aurora-complaint.pdf
    office-floor-plan.png
  views/
    open-matters.yml
```

## Folders

New notes land in the vault root, unless you create one from inside a folder in the tree, in which case they land there. A new untitled note takes its filename from its first H1, slugged. After that the filename only changes when you rename it ([Notes](/concepts/notes)).

Two folder names mean something:

| Folder | What it holds |
| --- | --- |
| `views/` | Saved views, one `.yml` file each. See [View filters](view-filters.md). |
| `attachments/` | Where pasted and uploaded images go. Created on demand. |

A folder named `type/` is kept out of the folder tree, which is why older vaults that stored type definitions there still look tidy. New type notes go in the root.

Hidden folders are skipped: anything starting with a dot, which covers `.git`, and dotfiles are ignored too.

## Notes that are not plain notes

Two files in the Sumi tree above are Markdown and still behave differently from a note. `person.md` holds `type: Type`, which makes it the definition of the Person type. `sumi-caseload-plan.md` carries `_display: sheet`, so its CSV body opens as a grid ([Spreadsheet file format](spreadsheet-format.md)). A whiteboard would be a note too, its board stored as a fenced `tldraw` block, which is why boards sit with the notes and stay out of `attachments/`.

The PDF and the PNG are just files. The scanner indexes every visible file and the folder tree shows them where they are. **All Notes** lists them only if you turn on **Show PDFs**, **Show Images** or **Show Unsupported Files** under **All Notes visibility**; all three start off.

## Git and the cache

Creating a new vault initializes a Git repository in it. Opening a folder that has none works, and the app offers to set one up, but the history, dates and sync features need the repo.

The cache lives outside the vault, at `~/.metis/cache`, one JSON file per vault. Nothing in it is source of truth: delete it and the next scan rebuilds it. Set `METIS_CACHE_DIR` to put it somewhere else.

Deleting a note deletes the file. There is no trash folder in the vault, so what gets a note back is **Restore Deleted Note**, which recovers it from Git. To take a note out of the way without deleting it, use **Archive Note**: it sets `_archived: true` and leaves the file where it is.

---

# Frontmatter keys

Generated from `site/reference/frontmatter-fields.md` for the docs route `/reference/frontmatter-fields`.

# Frontmatter keys

Frontmatter is ordinary YAML at the top of the note. No schema is enforced: a note with no frontmatter at all is a valid note. The keys below are the ones the app reads. Everything else becomes a custom property, which is where most of your fields will live.

Key matching is case-insensitive and spaces count as underscores, so `Sidebar Label` and `_sidebar_label` reach the same field.

```yaml
---
type: Project
status: Active
belongs_to: "[[person-helena-sumi]]"
has:
  - "[[person-caio-mendes]]"
court: 3ª Vara do Trabalho de São Paulo
deadline: 2026-03-18
_icon: scales
_color: blue
---
```

The body of that note starts with its title as a level-one heading, which is where the note's title comes from.

## Content keys

| Key | Meaning |
| --- | --- |
| `type` | The note's type. `is_a` is accepted as a synonym. The value `Type` marks the note as a type definition. |
| `status` | Lifecycle value, free text. On a type note it is the default status for new notes of that type. |
| `title` | Title override. |
| `aliases` | Other names for the note. |
| `belongs_to` | Parent relationship. |
| `related_to` | Lateral relationship. |
| `has` | Contained relationship. Any key starting with `has_` counts as one too. |

A relationship is any of those keys holding wikilinks, and that works on custom keys as well: `lead_lawyer: "[[person-rafael-okada]]"` counts as a relationship. That is how the sidebar, backlinks and view filters see connections.

Dates and URLs are plain custom properties. A property whose name is `date`, `deadline`, `due`, `start`, `end` or `scheduled` gets a date editor, and a value that looks like a URL gets a link editor, but neither name is reserved.

Creation and modification dates are not frontmatter. They come from Git history, falling back to the file timestamps.

## System keys

Keys starting with `_` belong to the app. They stay plain YAML, so raw mode can read and fix them, and they are hidden from the Properties panel.

| Key | Meaning |
| --- | --- |
| `_display` | `text` or `sheet`. Omit for a normal note. The legacy `_format` is still read. |
| `_width` | `normal` or `wide`. Any other value is ignored. |
| `_icon` | An emoji, a Phosphor icon name in kebab-case, or an `https` image URL. An unknown name shows no icon. A bare `icon` key is read and rewritten as `_icon`. |
| `_color` | Accent color. Read from `color` as well. |
| `_favorite` | Boolean. The star. |
| `_favorite_index` | Integer, the order of favorites. |
| `_organized` | Boolean. What the Inbox checks and what **Toggle Organized** writes. |
| `_archived` | Boolean. Archiving sets this, and nothing is moved or deleted. |
| `_order` | Integer. Order of a type in the sidebar. |
| `_sidebar_label` | Sidebar label for a type. |
| `_sort` | Default note-list sort for a type. |
| `_list_properties_display` | List of property names shown as chips in the note list for that type. |
| `_pinned_properties` | Reserved system key. Hidden from the Properties panel like the rest. |
| `_sheet` | Sheet presentation: `show_grid_lines`, `frozen_rows`, `frozen_columns`, plus `columns`, `rows` and `cells` sections. |

Everything nested below a system key is private to its feature too. The sheet editor keeps a cell's number format at a path like `_sheet.cells.C2.num_fmt`, and the Properties panel never lists it.

A few non-underscore keys are also reserved and stay out of the property list: `status`, `template`, `view`, `visible` and `aliases`.

## Custom properties

Anything else is yours. Sumi Advocacia puts `court`, `opposing_counsel` and `fee_arrangement` on matter notes, and `oab_number` on the people. Pin the ones you look at most through the note list and the type's `_list_properties_display`, and the rest stay in the Properties panel.

---

# Keyboard shortcuts

Generated from `site/reference/keyboard-shortcuts.md` for the docs route `/reference/keyboard-shortcuts`.

# Keyboard shortcuts

`Cmd` on macOS, `Ctrl` on Windows and Linux. The app shortcuts come from one manifest that feeds both the renderer and the native menu, so what the menu shows and what the key does cannot drift apart.

While a text field has focus, Undo, Redo, Go Back, Go Forward and Delete Note are left to the field. **Find in Note** only fires inside the editor. In the web build the browser keeps most single-modifier keys, so New Note, Quick Open and the three layouts move to `Cmd+Alt+N`, `Cmd+Alt+P` and `Cmd+Alt+1` through `3`.

## Files and notes

| Keys | Action |
| --- | --- |
| `Cmd+N` | **New Note** |
| `Cmd+P` or `Cmd+O` | **Quick Open** |
| `Cmd+S` | **Save**, flushing the pending autosave right away |
| `Cmd+D` | **Add to Favorites** or **Remove from Favorites** |
| `Cmd+E` | **Toggle Organized** on the current note |
| `Cmd+Backspace` or `Cmd+Delete` | **Delete Note** |
| `Cmd+Shift+O` | **Open in New Window** |
| `Cmd+,` | **Open Settings** |

## Finding and moving around

| Keys | Action |
| --- | --- |
| `Cmd+K` | **Command Palette**. With text selected in the rich editor it opens the link tool instead |
| `Cmd+F` | **Find in Note**, or list search when the note list has focus |
| `Cmd+Shift+F` | **Find in Vault** |
| `Cmd+Left` | **Go Back** |
| `Cmd+Right` | **Go Forward** |
| `Cmd+Alt+Up` / `Cmd+Alt+Down` | Previous or next note in the current list |

## Layout and view

| Keys | Action |
| --- | --- |
| `Cmd+1` | **Editor Only** |
| `Cmd+2` | **Editor + Note List** |
| `Cmd+3` | **All Panels** |
| `Cmd+Shift+I` | **Toggle Properties Panel** |
| `Cmd+Shift+T` | **Toggle Table of Contents** |
| `Cmd+Shift+L` | **Toggle AI Panel** |
| `Cmd+\` | **Toggle Raw Editor** |
| `Cmd+=` | **Zoom In** |
| `Cmd+-` | **Zoom Out** |
| `Cmd+0` | **Actual Size** |

## Editing

| Keys | Action |
| --- | --- |
| `Cmd+Z` | **Undo** |
| `Cmd+Shift+Z`, or `Ctrl+Y` off macOS | **Redo** |
| `Cmd+Shift+V` | **Paste without Formatting** |
| `Cmd+T` | Turn the current block into a todo, or back into a paragraph |
| `Cmd+Shift+M` | Toggle the Markdown highlight on the selection |
| `Cmd+Shift+Backquote` | Turn the current block into a code block |
| ` ``` ` plus a language, then `Enter` | Same, as you type |
| `Tab` / `Shift+Tab` | Nest or unnest the current list item |
| `Cmd+click` | Follow a link or a wikilink |

## Block selection

Press `Esc` in the rich editor to select the block you are in. These keys work while that selection is active, and `Enter` puts you back in the text.

| Keys | Action |
| --- | --- |
| `Esc` | Select the current block, then clear the selection |
| `Enter` | Return to editing the last selected block |
| `Up` / `Down` | Move the selection |
| `Shift+Up` / `Shift+Down` | Extend the selection |
| `Cmd+Shift+Up` / `Cmd+Shift+Down` | Move the selected blocks |
| `Cmd+Enter` | Collapse or expand a selected heading |
| `Backspace` | Delete the selected blocks |
| `Cmd+B`, `Cmd+I`, `Cmd+U`, `Cmd+E`, `Cmd+Shift+X` | Bold, italic, underline, inline code, strikethrough |
| `Cmd+C`, `Cmd+X`, `Cmd+V` | Copy, cut, paste blocks |

## Spreadsheets

In a sheet note, `Cmd+S` saves and `Esc` gives the keyboard back to the app. `Enter`, `Tab` and the arrow keys commit a cell and move on, with `Shift` reversing the direction. `Cmd` plus an arrow jumps to the edge of the data, and `F2` edits the active cell.

Whiteboards have no shortcuts of their own beyond `Esc` to leave a dialog or fullscreen. The rest belongs to tldraw.

## Multi-select in the note list

`Shift+click` selects a range of notes, then `Cmd+E` organizes them and `Cmd+Backspace` deletes them all. `Cmd+A` selects every visible note and `Esc` clears the selection. `Cmd+click` opens the neighborhood of a note, and `Cmd+Shift+click` opens it in a new window.

Many commands have no shortcut at all: **Archive Note**, **Export PDF**, **Restore Deleted Note**, **Toggle Backlinks**, **New Type** and every vault command. Run them from `Cmd+K`, which is also the fastest way to see the current command set.

---

# Releases and updates

Generated from `site/reference/release-channels.md` for the docs route `/reference/release-channels`.

# Releases and updates

Versions are plain SemVer, starting at `v0.1.0`. The tag has to match `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`, so a build never claims a version its source does not carry.

## What the release pipeline produces

One target: Apple Silicon macOS 11 or later. The build is signed, notarized and stapled, and the disk image is verified after being mounted. It lands on a **draft** GitHub release together with a signed updater archive, its signature, `latest.json`, a manifest and `SHA256SUMS`.

Drafts are invisible to the update endpoint. Publishing the release is the act that ships an update, which is exactly the point: a build can be finished and verified without anyone's app moving.

Linux, Windows and Intel macOS builds are not produced by that pipeline, so they get no automatic updates. Their update check stops before any network request and the app says **Automatic updates are not configured for this build.** A Linux install from a system package reports that the package manager owns the upgrade.

## How an installed copy checks

The app asks `https://metisapp.com.br/updates/stable/latest.json` three seconds after launch, and again whenever you click the build label in the status bar or run **Check for Updates** from the command palette. That URL redirects to the newest published, non-prerelease GitHub release. Until a release is published it answers 404: automatic checks stay quiet about it, a manual check tells you it failed.

Every download is verified against the public key compiled into the app before it is installed. A file that does not match that key is not installed, whatever the server says. Only the main window checks, offers and installs; background checks never interrupt a manual check or a restart you already agreed to.

Turn the background check off in Settings with **Check for updates automatically**.

## The channel setting

Settings has a **Release channel** option, **Stable** or **Alpha**. Stable is the path described above. Alpha currently receives the same releases as Stable, because a separate alpha feed is not published yet. Leave it on **Stable**.

## Public downloads

There is no public download yet. The whiteboard uses tldraw under an evaluation license, and binary distribution waits on a continued license. Draft release assets are visible only to people with write access on [the repository](https://github.com/hdoria/metis).

Mobile over-the-air updates are off unless an Expo project of our own is configured, and the mobile build reports that plainly.

---

# Spreadsheet File Format

Generated from `site/reference/spreadsheet-format.md` for the docs route `/reference/spreadsheet-format`.

# Spreadsheet File Format

A sheet note is a Markdown file: frontmatter, then a CSV body. The grid is never wrapped in a fence or a Markdown table, and nothing binary goes in the file. Editing workflow: [Use Spreadsheets](/guides/use-spreadsheets). Formulas: [Spreadsheet Formulas](/reference/spreadsheet-functions).

## Example: Sumi caseload plan

```md
---
type: Project
_display: sheet
status: Active
tags:
  - billing
_sheet:
  frozen_rows: 1
  columns:
    A:
      width: 260
    C:
      width: 120
  cells:
    A4:
      bold: true
    E4:
      num_fmt: "0.00%"
      fill_color: "#fff4d6"
---
Matter,Hours 26q1,Fees 26q1,Target,On target
[[project-aurora-labor-defense]],142,86000,90000,=C2/D2
[[project-vale-norte-contract]],98,61000,70000,=C3/D3
Total,=SUM(B2:B3),=SUM(C2:C3),=SUM(D2:D3),=C4/D4
```

Each matter row starts with a wikilink, the middle columns are plain numbers, and the last column divides fees by target. The bold total label, the highlighted percentage and the wider columns live in `_sheet`; the CSV only knows values.

## Body

Each line is a row and each comma starts a new cell. Both `\n` and `\r\n` parse, and Métis keeps whichever terminator the file already had.

Quoting follows CSV. A cell gets double quotes when it contains a comma, a double quote, a line break, or whitespace at either end, and a quote inside a quoted cell is doubled. On save, empty rows at the end of the file and empty cells at the end of a row are dropped.

An input that starts with `=` is a formula. Anything else is stored as typed.

## What makes it a sheet

The note opens as a grid when `_display` is `sheet`, compared after trimming and ignoring case. Any other value, or no key, gives a text note. Older files may say `_format: sheet`, which still works; if both keys are present, `_display` decides. A binary file never opens as a sheet, whatever its frontmatter claims.

The rest of the frontmatter behaves as on any note. `type`, `status`, `date`, `tags`, `url`, `belongs_to` and your own properties keep their meaning ([Frontmatter Fields](/reference/frontmatter-fields)). `_sheet` is a system key: hidden from the Properties panel, visible in the raw editor.

## Vault references inside formulas

A formula can reach outside its own grid with a wikilink followed by a dot. The link resolves the way any Métis link does (filename, path, or title when only one note has it), and what follows the dot decides what gets read:

| Form | Reads |
| --- | --- |
| `[[project-lins-estate]].status` | A scalar frontmatter value. More dots walk into nested keys. |
| `[[partners-meeting-2026-03-02]].3` | Line 3 of the note body, counted from 1 after the frontmatter. |
| `[[sumi-fee-schedule]].C4` | A cell in another sheet note. `$` pins the column or row. |

A single segment that looks like an A1 address is always read as a cell. Property references see frontmatter only, so `title` and `path` work in [Vault Expressions](/reference/vault-expressions) and fail here.

Chains resolve four levels deep. Past that depth, and for a cycle, a missing or ambiguous note, a missing property or a value that is a list or map, the cell shows `#N/A`.

## The `_sheet` block

### Whole grid

| Key | Value |
| --- | --- |
| `frozen_rows` | Integer, 0 or more. Rows that stay at the top while scrolling. |
| `frozen_columns` | Integer, 0 or more. Columns that stay at the left. |
| `show_grid_lines` | Boolean. |

### Column and row sizes

`columns.<letter>.width` sets a column width (`columns.A.width: 220`). `rows."<number>".height` sets a row height, with the one-based row number quoted as a YAML string.

### Cells

Cell entries sit under `cells`, keyed by address (`C2`, `E14`, `AB7`):

| Key | Value |
| --- | --- |
| `bold`, `italic`, `underline`, `strike` | Boolean. |
| `font_size` | Number. |
| `font_color`, `fill_color` | String. |
| `horizontal_align`, `vertical_align` | String, set by hand. |
| `wrap_text` | Boolean. |
| `border_top`, `border_right`, `border_bottom`, `border_left` | String: a style, then optionally a space and a color, as in `"thin #d0d7de"`. |
| `num_fmt` | String. A spreadsheet number format code. |

A value of the wrong type is skipped. Write `bold: "yes"` and the next save drops it.

Métis writes the block in a fixed order: grid keys, columns by index, rows by number, cells by row then column. A sheet with no presentation state gets no `_sheet` key.

### Number formats

The cell's right-click menu writes four codes, and **Auto** deletes the code:

| Menu item | `num_fmt` |
| --- | --- |
| **Percentage** | `0.00%` |
| **Number** | `#,##0.00` |
| **Currency (EUR)** | `"€"#,##0.00` |
| **Currency (USD)** | `"$"#,##0.00` |

For any other code, `#,##0` or `yyyy-mm-dd` for example, edit `_sheet` by hand. The code only affects display. The CSV keeps the raw input.

### Styles that arrive as Markdown

A literal cell written with Markdown emphasis is unwrapped on import and the emphasis moves into `_sheet`:

| Cell text | Stored value | Style |
| --- | --- | --- |
| `~~Withdrawn~~` | `Withdrawn` | strike |
| `**Subtotal**` or `__Subtotal__` | `Subtotal` | bold |
| `*Projected*` or `_Projected_` | `Projected` | italic |
| `***Subtotal***` | `Subtotal` | bold and italic |

Formulas and empty wrappers stay as they are. After the next save, the body has the bare text and `_sheet` has the style.

## Writing sheet files from code

The safe minimum is to change cells in the CSV body and leave the frontmatter as it is. Use a real CSV reader and writer, quote any cell that gains a comma, a quote, a newline or edge whitespace, and write formulas back as formulas, vault references included. If you do touch frontmatter, keep the `---` lines and `_display: sheet`, and only edit `_sheet` keys listed above. A second table is a second sheet note, because one file holds one grid.

---

# Spreadsheet Formulas

Generated from `site/reference/spreadsheet-functions.md` for the docs route `/reference/spreadsheet-functions`.

# Spreadsheet Formulas

A cell input that starts with `=` is a formula. IronCalc evaluates it. Métis adds the vault reference forms below and the autocomplete catalog; everything else is IronCalc behavior, so check the IronCalc docs when a result surprises you.

The `[[note]].field` targets here also work in `{{...}}` expressions from HTML blocks. See [Vault Expressions](/reference/vault-expressions).

## Syntax in one paragraph

Formulas use the usual spreadsheet grammar: `+ - * / ^` for arithmetic, `&` to join text (`="26q" & 1`), comparisons such as `E4>0.9` inside `IF`, parentheses for precedence, and `C2:C7` for a range in the same sheet. A `$` pins what follows it when the formula is copied: `$C$4` stays fixed, `C$4` keeps its row, `$C4` keeps its column.

## Formulas from the caseload plan

`sumi-caseload-plan.md` has one row per matter: column A names it, B holds hours, C fees billed, D the quarterly target and E the share of target reached. Lívia uses these at the monthly billing close:

| Formula | What it gives her |
| --- | --- |
| `=SUM(C2:C4)` | Fees billed across the three matters. |
| `=C2/SUM($C$2:$C$4)` | One matter's share of the total; copy it down and the range stays put. |
| `=SUM(C2:C4)-SUM(B2:B4)*450` | Fees above a R$ 450 hourly floor. |
| `=IF(D2=0, 0, C2/D2)` | Share of target, without a divide-by-zero on a matter that has none yet. Format the cell `0.00%`. |
| `=IFERROR(C2/B2, 0)` | Effective hourly rate, 0 when no hours are logged. |
| `=IFS(E2>=1, "On target", E2>=0.8, "Close", TRUE, "Behind")` | A label for the partners meeting. |
| `=EOMONTH(TODAY(), 0)` | The close date for this month. |
| `=YEAR(F2) & "q" & ROUNDUP(MONTH(F2)/3, 0)` | The quarter label, `2026q1` style, from a date in F. |
| `=XLOOKUP("Padaria Aurora", A2:A20, C2:C20)` | Aurora's fees, by name. `MATCH`, `INDEX` and `VLOOKUP` work too. |
| `=B2*[[sumi-fee-schedule]].$B$2` | Hours times the rate kept in another sheet note. |
| `=IF([[project-lins-estate]].status="Closed", 0, C4)` | Zero out a matter whose note says it is closed. |

## Vault references

The last two rows above reach outside the grid. A wikilink, a dot, and then one of three things.

**A property name** reads one scalar from that note's frontmatter, and further dots walk nested keys:

```txt
=[[project-lins-estate]].status
=[[person-caio-mendes]].workload.hours_per_week
=[[clients/padaria-aurora.md]].retainer
```

Strings, numbers and booleans come through as literals. A list or map, a missing key, a missing note or a link that matches more than one note gives `#N/A`. A single segment that looks like an A1 address, `B2` for instance, is always read as a cell, so avoid property names in that shape.

**A number** reads one line of the note body, counted from 1 after the frontmatter, commas and all:

```txt
=[[partners-meeting-2026-03-02]].3
```

**An A1 address** reads one cell from another sheet note, and `$` pins column or row exactly as it does inside a sheet:

```txt
=[[sumi-fee-schedule]].C4
=ROUND([[sumi-fee-schedule]].$D$9/12, 2)
```

Cross-note references are single cells. Ranges only work inside one sheet note. The address form splits the target's grid on commas; the line form returns the line untouched.

References that point at other references resolve four levels deep. A deeper chain or a cycle shows `#N/A`.

## Autocomplete

Type two characters of a function name inside a formula and the suggestion list opens. It matches on prefix, in catalog order, and shows at most eight entries. Names with digits and dots work, so `BIN2DEC` and `ERFC.PRECISE` are reachable. Accepting a suggestion inserts the name and an opening parenthesis unless one is already there.

A token ends at `=`, `+`, `-`, `*`, `/`, `^`, `&`, `(`, `,`, `;` or `{`, which is how `=SUM(AVE` still suggests `AVERAGE`.

## The catalog

195 IronCalc functions are in the catalog. Group names below are the labels the suggestion list shows, and the count is how many that group contributes.

| Group | Functions |
| --- | --- |
| Math and trigonometry (28) | `ABS` `ACOS` `ACOSH` `ASIN` `ASINH` `ATAN` `ATAN2` `ATANH` `COS` `COSH` `PI` `POWER` `PRODUCT` `RAND` `RANDBETWEEN` `ROUND` `ROUNDDOWN` `ROUNDUP` `SIN` `SINH` `SQRT` `SQRTPI` `SUBTOTAL` `SUM` `SUMIF` `SUMIFS` `TAN` `TANH` |
| Statistical (14) | `AVERAGE` `AVERAGEA` `AVERAGEIF` `AVERAGEIFS` `COUNT` `COUNTA` `COUNTBLANK` `COUNTIF` `COUNTIFS` `GEOMEAN` `MAX` `MAXIFS` `MIN` `MINIFS` |
| Logical (11) | `AND` `FALSE` `IF` `IFERROR` `IFNA` `IFS` `NOT` `OR` `SWITCH` `TRUE` `XOR` |
| Text (22) | `CONCAT` `CONCATENATE` `EXACT` `FIND` `LEFT` `LEN` `LOWER` `MID` `REPT` `RIGHT` `SEARCH` `SUBSTITUTE` `T` `TEXT` `TEXTAFTER` `TEXTBEFORE` `TEXTJOIN` `TRIM` `UNICODE` `UPPER` `VALUE` `VALUETOTEXT` |
| Date and time (8) | `DATE` `DAY` `EDATE` `EOMONTH` `MONTH` `NOW` `TODAY` `YEAR` |
| Lookup and reference (13) | `CHOOSE` `COLUMN` `COLUMNS` `HLOOKUP` `INDEX` `INDIRECT` `LOOKUP` `MATCH` `OFFSET` `ROW` `ROWS` `VLOOKUP` `XLOOKUP` |
| Information (17) | `ERROR.TYPE` `FORMULATEXT` `ISBLANK` `ISERR` `ISERROR` `ISEVEN` `ISFORMULA` `ISLOGICAL` `ISNA` `ISNONTEXT` `ISNUMBER` `ISODD` `ISREF` `ISTEXT` `NA` `SHEET` `TYPE` |
| Financial (28) | `CUMIPMT` `CUMPRINC` `DB` `DDB` `DOLLARDE` `DOLLARFR` `EFFECT` `FV` `IPMT` `IRR` `ISPMT` `MIRR` `NOMINAL` `NPER` `NPV` `PDURATION` `PMT` `PPMT` `PV` `RATE` `RRI` `SLN` `SYD` `TBILLEQ` `TBILLPRICE` `TBILLYIELD` `XIRR` `XNPV` |
| Engineering (54) | `BESSELI` `BESSELJ` `BESSELK` `BESSELY` `BIN2DEC` `BIN2HEX` `BIN2OCT` `BITAND` `BITLSHIFT` `BITOR` `BITRSHIFT` `BITXOR` `COMPLEX` `CONVERT` `DEC2BIN` `DEC2HEX` `DEC2OCT` `DELTA` `ERF` `ERF.PRECISE` `ERFC` `ERFC.PRECISE` `GESTEP` `HEX2BIN` `HEX2DEC` `HEX2OCT` `IMABS` `IMAGINARY` `IMARGUMENT` `IMCONJUGATE` `IMCOS` `IMCOSH` `IMCOT` `IMCSC` `IMCSCH` `IMDIV` `IMEXP` `IMLN` `IMLOG10` `IMLOG2` `IMPOWER` `IMPRODUCT` `IMREAL` `IMSEC` `IMSECH` `IMSIN` `IMSINH` `IMSQRT` `IMSUB` `IMSUM` `IMTAN` `OCT2BIN` `OCT2DEC` `OCT2HEX` |

A name missing from that table is missing from autocomplete, which does not prove IronCalc rejects it. Type it out in full and look at the cell.

Forty of the names carry a hand-written signature and one-line description in the suggestion list: the arithmetic and aggregation workhorses, the `IF` family, the lookups, the date parts and the common text functions. The rest fall back to a generic label naming their group.

## IronCalc documentation

Upstream pages carry the per-function syntax. They also cover functions the bundled IronCalc build may not have yet.

| Group | Page |
| --- | --- |
| Math and trigonometry | [math-and-trigonometry](https://docs.ironcalc.com/functions/math-and-trigonometry.html) |
| Statistical | [statistical](https://docs.ironcalc.com/functions/statistical.html) |
| Logical | [logical](https://docs.ironcalc.com/functions/logical.html) |
| Text | [text](https://docs.ironcalc.com/functions/text.html) |
| Date and time | [date-and-time](https://docs.ironcalc.com/functions/date-and-time.html) |
| Lookup and reference | [lookup-and-reference](https://docs.ironcalc.com/functions/lookup-and-reference.html) |
| Information | [information](https://docs.ironcalc.com/functions/information.html) |
| Financial | [financial](https://docs.ironcalc.com/functions/financial.html) |
| Engineering | [engineering](https://docs.ironcalc.com/functions/engineering.html) |

Also useful: [value types](https://docs.ironcalc.com/features/value-types.html), [error types](https://docs.ironcalc.com/features/error-types.html), [optional arguments](https://docs.ironcalc.com/features/optional-arguments.html), [formatting values](https://docs.ironcalc.com/features/formatting-values.html) and [unsupported features](https://docs.ironcalc.com/features/unsupported-features.html).

---

# Platforms

Generated from `site/reference/supported-platforms.md` for the docs route `/reference/supported-platforms`.

# Platforms

Four targets live in this repository, and they are not at the same level of finish.

| Target | Where it lives | State |
| --- | --- | --- |
| Desktop app (Tauri 2) | `src-tauri/` with the React shell in `src/` | macOS, Windows and Linux build from source. Only Apple Silicon macOS 11 or later has a release pipeline. |
| Mobile app (Expo) | `apps/mobile/` | iOS and Android build from source with the native SDKs. No public TestFlight or Play listing. |
| Web shell | `apps/web/` | Static build of the same React shell, no Tauri runtime. `pnpm build:web`, then `pnpm preview:web`. |
| Vault server | `apps/server/` | Hosts one vault as a Git working clone for the web shell. Node 22.14 or newer, plus `git` on the `PATH`. |

## Desktop

Building the desktop app needs the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your system: a Rust toolchain plus the platform webview and build tools.

Signed and notarized builds exist for Apple Silicon macOS only, and those are the builds that get automatic updates. A Windows, Linux or Intel macOS build runs, but its update check stops before any network request. See [Releases and updates](release-channels.md).

A vault is a folder of Markdown files, so the same vault opens on any of these targets. What differs is which features the host can offer: Git operations, the local AI agent and native windows exist on desktop, and the web shell depends on the server for file access.

## Mobile

The mobile app reads a vault from the device filesystem or from a linked folder, and syncs through GitHub. Over-the-air updates stay off unless a Métis-owned Expo project is configured, and the app says so in its update screen.

Run it with `pnpm mobile:start`, or `pnpm mobile:ios` for a simulator.

## Reporting a platform problem

Start from **Copy Diagnostics** in the **Contribute** dialog ([Contributing](contribute.md)); it fills in the build and platform for you. Add what it cannot know: Intel or Apple Silicon if you built it yourself, whether the vault is a plain folder, a Git repo or a linked mobile folder, and the steps that trigger the problem.

---

# Vault Expressions

Generated from `site/reference/vault-expressions.md` for the docs route `/reference/vault-expressions`.

# Vault Expressions

`{{...}}` inside an HTML block is a vault expression. Métis replaces it with a value from the vault before it sanitizes and renders the block. Helena's header on the Aurora matter note uses four of them:

```html
<h2>{{title}}</h2>
<p>{{upper(status)}} · next hearing {{formatDate(hearing_date, "long")}}</p>
<p>Deadline owner: {{[[person-caio-mendes]].title}}</p>
```

Sheet formulas read the same `[[note]].field` targets, with IronCalc doing any math. The differences are at the end of this page.

## Targets

On the note that holds the block:

| Expression | Reads |
| --- | --- |
| `{{status}}` | A frontmatter property. |
| `{{this.status}}` | The same property, with `this` spelled out. |
| `{{deadline.owner}}` | A nested key. |

On another note, named by a wikilink:

| Expression | Reads |
| --- | --- |
| `{{[[project-lins-estate]].status}}` | A property. |
| `{{[[person-caio-mendes]].workload.hours_per_week}}` | A nested key. |
| `{{[[project-metis-intake]].has_notes}}` | A relationship field, as a comma-joined list. |
| `{{[[project-aurora-labor-defense]].title}}` | The note's display title. |
| `{{[[partners-meeting-2026-03-02]].3}}` | Line 3 of the body, counting from 1 after the frontmatter. |
| `{{[[sumi-caseload-plan]].C4}}` | Cell C4 of a sheet note. |

The wikilink resolves like any link in Métis: by filename, path or title, provided exactly one note matches. After the dot, an A1-shaped single segment is a cell and a bare number is a line. A cell reference splits the grid on commas; a line reference keeps the line whole, commas included.

A property name is looked up in frontmatter, then in the note's relationship fields and indexed properties. If none has it, four built-in fields answer: `title`, `status`, `path` and `filename`. Names match loosely on case and punctuation, so `{{Hours per week}}` reaches `hours_per_week`.

## Helpers

Numbers and dates:

| Helper | Example |
| --- | --- |
| `formatCurrency(value, currency, digits?)` | `{{formatCurrency(fees_26q1, "BRL", 0)}}` |
| `formatPercent(value, digits?)` | `{{formatPercent(intake_rate, 1)}}` |
| `formatNumber(value, digits?)` | `{{formatNumber(billable_hours, 0)}}` |
| `round(value, digits?)` | `{{round(on_time_filings, 1)}}` |
| `formatDate(value, format?)` | `{{formatDate(hearing_date, "long")}}` |

`formatCurrency` returns nothing unless you give it a three-letter currency code. `formatDate` accepts `short`, `medium` (the default), `long` and `YYYY-MM-DD`. Both follow the app locale.

The numeric helpers take numbers or numeric strings, after removing `$`, `€`, `£`, commas and spaces. `"86,000"` parses. `"R$ 86.000"` does not, because the `R` survives the cleanup.

Text:

| Helper | Example |
| --- | --- |
| `trim(value)` | `{{trim(client_name)}}` |
| `upper(value)`, `lower(value)`, `title(value)` | `{{title(status)}}` |
| `replace(value, from, to)` | `{{replace(status, "_", " ")}}` |
| `truncate(value, length, suffix?)` | `{{truncate(summary, 120)}}` |

`replace` swaps every occurrence of a literal string; regex characters are matched as typed. `truncate` keeps `length` characters and adds `...`, or your own suffix.

Empty values and data:

| Helper | Example |
| --- | --- |
| `default(value, fallback)` | `{{default(owner, "Unassigned")}}` |
| `isEmpty(value)` | `{{isEmpty(hearing_date)}}` |
| `json(value)` | `{{json([[project-metis-intake]].has_notes)}}` |

Empty means `null`, `""` or `[]`. If any argument fails to resolve, a helper gives up, with two exceptions: `default` and `json` read the unresolved argument as empty and keep going.

Expressions have one operator. `+` concatenates strings:

```html
<p>{{client_name + " (" + status + ")"}}</p>
```

For sums or comparisons, do them in a sheet note and read the result cell. Expressions have no loops, assignment, custom functions or network access, and they never inject raw HTML.

## Output

A value is a string, number, boolean, `null` or an array of those. Arrays print joined with `, `.

Everything prints as escaped text. A property holding `<strong>Open</strong>` shows the tags literally.

When an expression cannot be parsed or resolved, the escaped `{{status}}` stays on the page. A broken dashboard looks broken, which is the failure you want to notice.

## json() for scripts

An HTML block that runs a script usually wants data. Put `json(...)` in a non-executing script tag:

```html
<script type="application/json" id="matters">
{{json([[project-metis-intake]].has_notes)}}
</script>
```

Scalars and plain arrays come out as their JSON form. A wikilink, or an array made only of wikilinks, comes out as one summary object per note:

```json
{
  "deepLink": "metis://sumi/project-aurora-labor-defense.md",
  "path": "/Users/sumi/sumi/project-aurora-labor-defense.md",
  "raw": "[[project-aurora-labor-defense]]",
  "status": "Active",
  "target": "project-aurora-labor-defense",
  "title": "Padaria Aurora labor claim"
}
```

`title` uses the link's alias when it has one. Unresolvable fields are `null`.

`<`, `>`, `&` and the Unicode line separators are escaped, so the payload cannot end its own script tag. Read it with `JSON.parse` from a block fenced with `scripts="sandboxed"` and build elements with DOM calls. More in [Use HTML Blocks](/guides/use-html-blocks).

## In sheet formulas

```txt
=[[sumi-caseload-plan]].C4
=[[project-lins-estate]].status
=[[partners-meeting-2026-03-02]].3
```

Two things change in a cell. Properties come from frontmatter only, so `title`, `path` and `filename` are unavailable. A reference that fails shows `#N/A` and the expression text does not stay visible. Formula details: [Spreadsheet Formulas](/reference/spreadsheet-functions).

---

# View filters

Generated from `site/reference/view-filters.md` for the docs route `/reference/view-filters`.

# View filters

A saved view is one YAML file in `views/` inside the vault. The extension has to be `.yml`. The file name is the view's identity, so renaming the file makes a different view.

Here is a view that Helena at Sumi Advocacia keeps open all day, `views/open-matters.yml`:

```yaml
name: Open matters
icon: scales
color: blue
sort: "modified:desc"
filters:
  all:
    - field: type
      op: equals
      value: Project
    - field: status
      op: any_of
      value:
        - Active
        - Waiting on client
```

## Top-level keys

| Key | Type | Notes |
| --- | --- | --- |
| `name` | string | Required. A file without it is skipped. |
| `filters` | group | Required. A map with exactly one key, `all` or `any`. |
| `icon` | string | A Phosphor icon name or an emoji. Without one the sidebar shows a funnel. |
| `color` | string | One of `red`, `orange`, `yellow`, `green`, `blue`, `purple`, `teal`, `pink`, `gray`. Anything else gets no accent. |
| `sort` | string | `option:direction`, for example `modified:desc`. |
| `order` | integer | Position in the sidebar. Views sort by `order`, then by file name. |
| `listPropertiesDisplay` | list of strings | Preserved on save. |

Anything else in the file is ignored. A file that fails to parse is skipped silently, and the other views keep working, so a view that vanished from the sidebar usually has a typo in an operator name.

## Groups

`all` means every child has to match. `any` means one is enough. A child is either a condition or another group, nested as deep as you want.

```yaml
filters:
  any:
    - field: belongs_to
      op: contains
      value: "[[project-aurora-labor-defense]]"
    - all:
        - field: type
          op: equals
          value: Person
        - field: related_to
          op: contains
          value: "[[project-aurora-labor-defense]]"
```

Archived notes are left out unless some condition in the tree names the `archived` field. There is no `not` group: use the negative operator instead.

## Operators

Ten exist. A condition is `field`, `op`, and `value` for the operators that take one.

| `op` | What it does |
| --- | --- |
| `equals` | Case-insensitive equality. On a list field, matches a single-element list. |
| `not_equals` | The inverse. |
| `contains` | Substring on text. On a list, an exact element match. On a relationship field, an exact link when the value is bracketed, a substring when it is plain text. |
| `not_contains` | The inverse. |
| `any_of` | `value` is a YAML list. True when the field matches one of the items. |
| `none_of` | True when it matches none of them. |
| `is_empty` | Missing, blank or false. |
| `is_not_empty` | The opposite. |
| `before` | Strictly earlier than a date. |
| `after` | Strictly later. |

The filter editor in the app offers eight of them. `any_of` and `none_of` work but you have to write them in the file by hand.

## Fields

| Field | Reads |
| --- | --- |
| `type` | The note's type. |
| `status` | The `status` property. |
| `title` | The title. |
| `filename` | The file name. |
| `body` | The note's text snippet (the indexed excerpt). |
| `archived`, `favorite` | Booleans. Use `value: true` or `value: false`. |
| anything else | A relationship field first, then a frontmatter property. |

There is no built-in field for the modified or created date, the path or the file kind. A view that filters by date needs a date property in the frontmatter, such as `deadline` on a matter note. Sorting by modification date still works, because `modified` is a sort option.

## Dates

`before`, `after` and a date `equals` accept an absolute date (`2026-03-02`, or a full timestamp) and a small relative grammar:

- `today`, `yesterday`, `tomorrow`
- `10 days ago`, `one week ago`, `three months ago`
- `in 1 week`, `in two days`

The amount is a number or a word up to twelve. The unit is `day`, `week`, `month` or `year`, with or without the `s`. Relative values resolve to midnight. `this week` and `-7d` do not parse, and anything unparseable makes the condition false, which errs toward showing fewer notes.

Caio's deadline review at Sumi is one condition:

```yaml
filters:
  all:
    - field: deadline
      op: before
      value: in 1 week
```

A numeric property is read as a Unix timestamp in seconds.

## Wikilinks

Relationship fields hold wikilinks, and matching works on the link stem, so `[[person-helena-sumi|Helena]]` matches `[[person-helena-sumi]]` and the alias `Helena`. Write the value in brackets when you want an exact link and plain when you want a substring.

## Regex

Add `regex: true` to a condition. It applies to `equals`, `not_equals`, `contains` and `not_contains`, and is ignored on everything else. Matching is always case-insensitive and unanchored, so `equals` with a regex behaves like a search unless you add `^` and `$`.

```yaml
filters:
  all:
    - field: title
      op: contains
      value: "^(aurora|vale norte)"
      regex: true
```

Patterns are capped at 256 characters and checked for the nesting that makes a regex blow up. A pattern that is invalid, too long or unsafe matches nothing, including on `not_contains`.

## Sorting

`sort` is `option:direction`. The direction is `asc` or `desc`, and it is required: a bare `title` is invalid and falls back to the default sort.

| Option | Sorts by |
| --- | --- |
| `modified` | The displayed modification date. |
| `created` | Creation date, falling back to modification date. |
| `title` | Title, with locale-aware comparison. |
| `status` | Active, Paused, Done, Finished, then by date. |
| `property:<Name>` | That property, with empty values last. A bare name that is not built in is read as a property. |

One key only. Changing the sort control in the note list writes it back into the view file, and a type's own sort wins over the view's.

---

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