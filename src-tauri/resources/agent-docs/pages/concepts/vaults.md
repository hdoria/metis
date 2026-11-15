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