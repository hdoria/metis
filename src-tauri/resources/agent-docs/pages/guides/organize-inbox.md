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