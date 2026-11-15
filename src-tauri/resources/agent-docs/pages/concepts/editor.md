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