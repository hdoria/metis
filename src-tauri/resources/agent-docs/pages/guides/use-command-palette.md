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