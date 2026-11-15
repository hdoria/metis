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