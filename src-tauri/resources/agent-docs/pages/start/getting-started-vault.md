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