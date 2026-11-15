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