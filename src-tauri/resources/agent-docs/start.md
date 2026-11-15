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