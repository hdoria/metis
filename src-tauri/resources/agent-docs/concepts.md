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