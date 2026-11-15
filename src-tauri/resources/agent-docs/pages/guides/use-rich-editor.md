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